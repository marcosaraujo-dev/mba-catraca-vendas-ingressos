import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { tickets } from '../../db/schema.js';
import { DEFAULT_PARTNER_API_KEY } from '../../shared/config.js';
import { createTestApp, type TestApp } from '../../test/helpers.js';
import { card, eventPayload, salesDriver, type Body, type Headers } from '../../test/sales.js';
import { lockEvent } from '../events/events.repository.js';
import { createGatewayProcessor } from '../tickets/gateway.js';
import { createTicketsRepository } from '../tickets/tickets.repository.js';
import { createDashboardRepository } from './dashboard.repository.js';
import type { DashboardDto } from './dashboard.service.js';

const EMPTY = { confirmed: 0, pending: 0, checkIns: 0, revenueCents: 0, refunded: 0 };
const BURST = 30;

let ctx: TestApp;
let organizer: Headers;
let participant: Headers;
const { createEvent, buy, bought } = salesDriver(() => ctx);

beforeAll(async () => {
  ctx = await createTestApp();
});
beforeEach(async () => {
  await ctx.reset();
  organizer = await ctx.loginAs('organizador.a@catraca.dev');
  participant = await ctx.loginAs('participante@catraca.dev');
});
afterAll(() => ctx.close());

const eventUrl = (eventId: string) => `/api/organizer/events/${eventId}`;
const read = (eventId: string, headers: Headers = organizer) =>
  ctx.app.inject({ method: 'GET', url: `${eventUrl(eventId)}/dashboard`, headers });

async function dashboard(eventId: string) {
  const response = await read(eventId);
  expect(response.statusCode).toBe(200);
  return response.json<{ data: DashboardDto }>().data;
}

/** Faz o gateway responder a tudo que vence até `ms` a partir de agora. */
const settle = (ms: number) =>
  createGatewayProcessor(createTicketsRepository(ctx.db), { error: () => undefined }).processDue(
    new Date(Date.now() + ms),
  );

const cancel = (eventId: string) =>
  ctx.app.inject({ method: 'POST', url: `${eventUrl(eventId)}/cancel`, headers: organizer });
const checkIn = (eventId: string, code: string) =>
  ctx.app.inject({ method: 'POST', url: `${eventUrl(eventId)}/checkins`, headers: organizer, payload: { code } });
const update = (eventId: string, changes: object) =>
  ctx.app.inject({ method: 'PUT', url: eventUrl(eventId), headers: organizer, payload: { ...eventPayload, ...changes } });
const partnerBuy = (eventId: string, ending = '0001') =>
  ctx.app.inject({
    method: 'POST',
    url: `/api/partner/events/${eventId}/purchases`,
    headers: { 'x-api-key': DEFAULT_PARTNER_API_KEY },
    payload: { buyerEmail: 'ana@example.com', cardNumber: card(ending) },
  });

describe('painel do evento', () => {
  it.each([
    ['rascunho', false],
    ['publicado sem vendas', true],
  ])('responde zeros e vagas iguais à lotação em evento %s', async (_label, publish) => {
    const eventId = await createEvent({}, publish);

    expect(await dashboard(eventId)).toEqual({ ...EMPTY, availableSeats: eventPayload.capacity });
  });

  it('soma cada status só dos ingressos do próprio evento, nos dois canais', async () => {
    const eventId = await createEvent({ capacity: 10 });
    await bought(eventId, participant, '0001');
    expect((await partnerBuy(eventId)).statusCode).toBe(202);
    await bought(eventId, participant, '0002');
    await settle(5_000);
    await bought(eventId, participant, '0003');
    expect((await partnerBuy(eventId, '0003')).statusCode).toBe(202);
    const other = await createEvent({ priceCents: 999 });
    await bought(other, participant);
    await settle(5_000);

    expect(await dashboard(eventId)).toEqual({
      ...EMPTY,
      confirmed: 2,
      pending: 2,
      revenueCents: 20000,
      availableSeats: 6,
    });
  });

  it('move a venda de pendente para confirmado e devolve a vaga da recusada', async () => {
    const eventId = await createEvent({ capacity: 2 });
    await bought(eventId, participant, '0001');
    await bought(eventId, participant, '0002');
    expect(await dashboard(eventId)).toEqual({ ...EMPTY, pending: 2, availableSeats: 0 });

    await settle(5_000);

    expect(await dashboard(eventId)).toEqual({ ...EMPTY, confirmed: 1, revenueCents: 10000, availableSeats: 1 });
  });

  it('soma o preço vigente em cada compra e acompanha o aumento de lotação', async () => {
    const eventId = await createEvent({ capacity: 2 });
    await bought(eventId, participant);
    await bought(eventId, participant);
    await settle(5_000);
    expect((await update(eventId, { capacity: 3, priceCents: 15000 })).statusCode).toBe(200);
    expect(await dashboard(eventId)).toMatchObject({ availableSeats: 1, revenueCents: 20000 });

    await bought(eventId, participant);
    await settle(5_000);

    expect(await dashboard(eventId)).toEqual({ ...EMPTY, confirmed: 3, revenueCents: 35000, availableSeats: 0 });
  });

  it('conta o check-in sem mudar confirmados nem receita', async () => {
    const eventId = await createEvent();
    const { code } = await bought(eventId, participant);
    await bought(eventId, participant);
    await settle(5_000);
    const before = await dashboard(eventId);

    await checkIn(eventId, code);
    await checkIn(eventId, code);

    expect(await dashboard(eventId)).toEqual({ ...before, checkIns: 1 });
  });

  it('em evento cancelado zera tudo menos os estornados, mesmo com vagas sobrando', async () => {
    const eventId = await createEvent({ capacity: 10 });
    const { code, ticketId } = await bought(eventId, participant);
    await bought(eventId, participant);
    await bought(eventId, participant, '0002');
    await settle(5_000);
    await bought(eventId, participant, '0003');
    await checkIn(eventId, code);
    expect(await dashboard(eventId)).toMatchObject({ checkIns: 1, pending: 1, availableSeats: 7 });

    expect((await cancel(eventId)).statusCode).toBe(200);
    await settle(60_000);

    expect(await dashboard(eventId)).toEqual({ ...EMPTY, refunded: 2, availableSeats: 0 });
    const [stored] = await ctx.db.select().from(tickets).where(eq(tickets.id, ticketId));
    expect(stored?.checkedInAt).not.toBeNull();
  });

  it('mostra zero vagas em evento cancelado sem nenhuma venda', async () => {
    const eventId = await createEvent();
    await cancel(eventId);

    expect(await dashboard(eventId)).toEqual({ ...EMPTY, availableSeats: 0 });
  });

  it('devolve como número a receita acima do limite de `integer`', async () => {
    // Preço máximo de um evento; 22 vendas passam de 2.147.483.647 centavos.
    const eventId = await createEvent({ capacity: 22, priceCents: 100_000_000 });
    for (let index = 0; index < 22; index += 1) await bought(eventId, participant);
    await settle(5_000);

    expect((await dashboard(eventId)).revenueCents).toBe(2_200_000_000);
  });

  it('nega quem não é o dono, sem números', async () => {
    const eventId = await createEvent();
    const cases: [Headers, string, number][] = [
      [{}, eventId, 401],
      [participant, eventId, 403],
      [await ctx.loginAs('organizador.b@catraca.dev'), eventId, 404],
      [organizer, 'evt_inexistente', 404],
      [organizer, 'evt%00', 422],
    ];

    for (const [headers, id, status] of cases) {
      const response = await read(id, headers);
      expect(response.statusCode).toBe(status);
      expect(response.json<Body<never>>().data).toBeUndefined();
    }
  });
});

describe('leitura do painel durante as vendas', () => {
  it('não espera o lock do evento', async () => {
    const eventId = await createEvent();

    const response = await ctx.db.transaction(async (tx) => {
      await lockEvent(tx, eventId);
      return read(eventId);
    });

    expect(response.statusCode).toBe(200);
  });

  it('enxerga um único instante, mesmo com uma venda no meio da leitura', async () => {
    const eventId = await createEvent();
    await bought(eventId, participant);

    const seen = await createDashboardRepository(ctx.db).withSnapshot(eventId, async (snapshot) => {
      const before = await snapshot.totalTickets();
      expect((await buy(eventId, participant)).statusCode).toBe(201);
      return { before, after: await snapshot.totalTickets(), occupied: await snapshot.countOccupied() };
    });

    expect(seen.after).toEqual(seen.before);
    expect(seen.occupied).toBe(1);
    expect((await dashboard(eventId)).pending).toBe(2);
  });

  it('mantém os números coerentes entre si durante uma rajada de compras', async () => {
    const eventId = await createEvent({ capacity: BURST });

    const [snapshots, sales] = await Promise.all([
      Promise.all(Array.from({ length: BURST }, () => dashboard(eventId))),
      Promise.all(Array.from({ length: BURST }, () => partnerBuy(eventId))),
    ]);

    expect(sales.map((response) => response.statusCode)).toEqual(Array(BURST).fill(202));
    for (const { confirmed, pending, availableSeats } of snapshots) {
      expect(confirmed + pending + availableSeats).toBe(BURST);
    }
    expect(await dashboard(eventId)).toMatchObject({ pending: BURST, availableSeats: 0 });
  });
});
