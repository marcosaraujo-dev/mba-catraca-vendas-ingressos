import { eq } from 'drizzle-orm';
import { Writable } from 'node:stream';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { events, users } from '../../db/schema.js';
import { loggerOptions } from '../../shared/logger.js';
import { createTestApp, type TestApp } from '../../test/helpers.js';
import { card, eventPayload, salesDriver, type Body, type Headers } from '../../test/sales.js';
import { createTicketsRepository, findByCode, findById } from './tickets.repository.js';
import { createTicketsService, type MyTicketDto, type PurchaseDto } from './tickets.service.js';

const BURST = 30;
const CAPACITY = 5;
const ROUNDS = 5;

const lines: string[] = [];
const stream = new Writable({
  write(chunk: Buffer, _encoding, done) {
    lines.push(chunk.toString());
    done();
  },
});

let ctx: TestApp;
let participant: Headers;
const { createEvent, buy, bought, availableSeats, storedTickets, storedJobs } = salesDriver(() => ctx);

beforeAll(async () => {
  ctx = await createTestApp({ logger: { ...loggerOptions, level: 'info', stream } });
});
beforeEach(async () => {
  await ctx.reset();
  participant = await ctx.loginAs('participante@catraca.dev');
  lines.length = 0;
});
afterAll(() => ctx.close());

const myTickets = async (headers: Headers) =>
  (await ctx.app.inject({ method: 'GET', url: '/api/my/tickets', headers })).json<Body<MyTicketDto[]>>().data;

async function signup(email: string): Promise<Headers> {
  const payload = { name: 'Outra Pessoa', email, password: 'segredo123' };
  await ctx.app.inject({ method: 'POST', url: '/api/auth/signup', payload });
  return ctx.loginAs(email, payload.password);
}

describe('compra', () => {
  it('nasce pendente, ocupa a vaga e agenda a resposta sem esperar o gateway', async () => {
    const eventId = await createEvent();
    const started = Date.now();

    const response = await buy(eventId, participant);

    expect(Date.now() - started).toBeLessThan(1000);
    expect(response.statusCode).toBe(201);
    const { data } = response.json<Body<PurchaseDto>>();
    expect(data?.status).toBe('pending');
    expect(data?.ticketId).toMatch(/^tkt_/);
    expect(data?.code).toMatch(/^[A-Z0-9]{8}$/);
    expect(await availableSeats(eventId)).toBe(eventPayload.capacity - 1);
    expect(await storedTickets()).toMatchObject([
      { priceCents: eventPayload.priceCents, buyerEmail: 'participante@catraca.dev', checkedInAt: null },
    ]);
    expect(await storedJobs()).toMatchObject([{ ticketId: data?.ticketId, approve: true, processedAt: null }]);
    expect(await findById(ctx.db, data?.ticketId ?? '')).toMatchObject({ code: data?.code });
    expect(await findByCode(ctx.db, data?.code ?? '')).toMatchObject({ id: data?.ticketId });
    expect(await findByCode(ctx.db, 'NAOEXIST')).toBeNull();
  });

  it.each([
    ['0001', true, 2_000, 4_000],
    ['0002', false, 2_000, 4_000],
    ['1234', false, 2_000, 4_000],
    ['0003', true, 31_000, 39_000],
    ['0004', false, 31_000, 39_000],
  ])('cartão final %s: aprova=%s e responde no intervalo', async (ending, approve, min, max) => {
    const eventId = await createEvent();

    await bought(eventId, participant, ending);

    const [ticket] = await storedTickets();
    const [job] = await storedJobs();
    const delay = (job?.dueAt.getTime() ?? 0) - (ticket?.createdAt.getTime() ?? 0);
    expect(job?.approve).toBe(approve);
    expect(delay).toBeGreaterThanOrEqual(min);
    expect(delay).toBeLessThanOrEqual(max);
  });

  it.each([
    ['ausente', {}],
    ['com 15 dígitos', { cardNumber: '4'.repeat(15) }],
    ['com 17 dígitos', { cardNumber: '4'.repeat(17) }],
    ['com letras', { cardNumber: '400000000000000a' }],
    ['com espaços', { cardNumber: '4000 0000 0000 0001' }],
    ['com quebra de linha', { cardNumber: `${card('0001')}\n` }],
    ['como número', { cardNumber: 4000000000000001 }],
  ])('recusa cartão %s com 422, sem criar nada', async (_case, payload) => {
    const eventId = await createEvent();

    const response = await buy(eventId, participant, payload);

    expect(response.statusCode).toBe(422);
    expect(response.json<Body<never>>().errors).toMatchObject([{ field: 'cardNumber' }]);
    expect(await storedTickets()).toEqual([]);
  });

  it('confere o cartão, depois o evento, depois a vaga', async () => {
    const soldOut = await createEvent({ capacity: 1 });
    const draft = await createEvent({}, false);
    const cancelled = await createEvent();
    await ctx.db.update(events).set({ status: 'cancelled' }).where(eq(events.id, cancelled));
    await bought(soldOut, participant);

    for (const id of [draft, cancelled, 'evt_inexistente', 'qualquer%20coisa']) {
      expect((await buy(id, participant, { cardNumber: '1' })).statusCode).toBe(422);
      expect((await buy(id, participant)).statusCode).toBe(404);
    }
    expect((await buy(soldOut, participant, { cardNumber: '1' })).statusCode).toBe(422);
    const response = await buy(soldOut, participant);
    expect(response.statusCode).toBe(409);
    expect(response.json<Body<never>>().errors).toEqual([{ code: 'SOLD_OUT', message: 'Ingressos esgotados' }]);
    expect(await storedTickets()).toHaveLength(1);
  });

  it('é só de participante: 401 sem sessão e 403 para organizador, inclusive em "Meus ingressos"', async () => {
    const eventId = await createEvent();
    const organizer = await ctx.loginAs('organizador.a@catraca.dev');
    const list = (headers: Headers) => ctx.app.inject({ method: 'GET', url: '/api/my/tickets', headers });

    expect((await buy(eventId, {})).statusCode).toBe(401);
    expect((await buy(eventId, organizer)).statusCode).toBe(403);
    expect((await list({})).statusCode).toBe(401);
    expect((await list(organizer)).statusCode).toBe(403);
    expect(await storedTickets()).toEqual([]);
  });

  it('usa o comprador da sessão, nunca o do corpo', async () => {
    const eventId = await createEvent();
    const [other] = await ctx.db.select().from(users).where(eq(users.email, 'organizador.b@catraca.dev'));

    await buy(eventId, participant, { cardNumber: card('0001'), userId: other?.id, email: other?.email });

    expect(await storedTickets()).toMatchObject([{ buyerEmail: 'participante@catraca.dev' }]);
    expect((await storedTickets())[0]?.buyerUserId).not.toBe(other?.id);
  });

  it('não grava nem registra em log o número do cartão', async () => {
    const eventId = await createEvent();
    const number = '4929123412340001';

    await buy(eventId, participant, { cardNumber: number });
    await buy(eventId, participant, { cardNumber: `${number}9` });

    const stored = JSON.stringify([await storedTickets(), await storedJobs()]);
    expect(lines.join('')).toContain('Compra registrada');
    expect(lines.join('')).not.toContain(number);
    expect(stored).not.toContain(number);
  });

  it('sorteia outro código quando há colisão, sem abortar a transação', async () => {
    const eventId = await createEvent();
    const codes = ['REPETIDO', 'REPETIDO', 'DIFERENT'];
    const service = createTicketsService(createTicketsRepository(ctx.db), () => codes.shift() ?? '');
    const purchase = () =>
      service.purchase({ eventId, buyer: { userId: null, email: 'Parceiro@Teste.dev' }, cardNumber: card('0001') });

    expect(await purchase()).toMatchObject({ ok: true, data: { code: 'REPETIDO' } });
    expect(await purchase()).toMatchObject({ ok: true, data: { code: 'DIFERENT' } });
    expect(await storedTickets()).toMatchObject([
      { buyerUserId: null, buyerEmail: 'parceiro@teste.dev' },
      { code: 'DIFERENT' },
    ]);
    expect(await storedJobs()).toHaveLength(2);
  });

  it(
    `com ${BURST} compras simultâneas em lotação ${CAPACITY}, aceita exatamente ${CAPACITY}, em ${ROUNDS} eventos`,
    { timeout: 60_000 },
    async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const eventId = await createEvent({ capacity: CAPACITY });

        const responses = await Promise.all(Array.from({ length: BURST }, () => buy(eventId, participant)));

        const statuses = responses.map((response) => response.statusCode);
        expect(statuses.filter((status) => status === 201)).toHaveLength(CAPACITY);
        expect(statuses.filter((status) => status === 409)).toHaveLength(BURST - CAPACITY);
        const stored = (await storedTickets()).filter((ticket) => ticket.eventId === eventId);
        expect(stored).toHaveLength(CAPACITY);
        expect(await availableSeats(eventId)).toBe(0);
      }
      const codes = (await storedTickets()).map((ticket) => ticket.code);
      expect(new Set(codes).size).toBe(ROUNDS * CAPACITY);
    },
  );
});

describe('Meus ingressos', () => {
  it('mostra só os do próprio participante, mais recentes primeiro', async () => {
    const first = await createEvent();
    const second = await createEvent({ name: 'Segundo' });
    const other = await signup('outra@teste.dev');
    const older = await bought(first, participant);
    const newer = await bought(second, participant);
    const theirs = await bought(first, other);

    expect(await myTickets(participant)).toEqual([
      {
        id: newer.ticketId,
        code: newer.code,
        status: 'pending',
        priceCents: eventPayload.priceCents,
        event: { id: second, name: 'Segundo', venue: eventPayload.venue, startsAt: eventPayload.startsAt },
      },
      expect.objectContaining({ id: older.ticketId }),
    ]);
    expect((await myTickets(other))?.map((ticket) => ticket.id)).toEqual([theirs.ticketId]);
  });

  it('não inclui compra sem conta, mesmo com o e-mail do participante', async () => {
    const eventId = await createEvent();
    const buyer = { userId: null, email: 'participante@catraca.dev' };

    await createTicketsService(createTicketsRepository(ctx.db)).purchase({ eventId, buyer, cardNumber: card('0001') });

    expect(await myTickets(participant)).toEqual([]);
    expect(await availableSeats(eventId)).toBe(eventPayload.capacity - 1);
  });

  it('mantém o preço da compra quando o evento muda de preço', async () => {
    const eventId = await createEvent();
    await bought(eventId, participant);
    const headers = await ctx.loginAs('organizador.a@catraca.dev');
    const url = `/api/organizer/events/${eventId}`;
    await ctx.app.inject({ method: 'PUT', url, headers, payload: { ...eventPayload, priceCents: 25000 } });

    await bought(eventId, participant);

    expect((await myTickets(participant))?.map((ticket) => ticket.priceCents)).toEqual([25000, 10000]);
  });
});
