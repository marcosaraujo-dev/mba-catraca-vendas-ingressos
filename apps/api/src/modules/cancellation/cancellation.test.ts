import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { events, tickets } from '../../db/schema.js';
import { createTestApp, type TestApp } from '../../test/helpers.js';
import { card, salesDriver, type Body, type Headers } from '../../test/sales.js';
import type { CheckInDto } from '../checkin/checkin.service.js';
import { createGatewayProcessor } from '../tickets/gateway.js';
import { createTicketsRepository, type TicketsRepository } from '../tickets/tickets.repository.js';
import type { PurchaseDto } from '../tickets/tickets.service.js';
import type { CancellationDto } from './cancellation.service.js';

const ROUNDS = 5;
const BURST = 30;

let ctx: TestApp;
let organizer: Headers;
let participant: Headers;
const { createEvent, buy, bought, storedTickets, storedJobs, statusOf } = salesDriver(() => ctx);

beforeAll(async () => {
  ctx = await createTestApp();
});
beforeEach(async () => {
  await ctx.reset();
  organizer = await ctx.loginAs('organizador.a@catraca.dev');
  participant = await ctx.loginAs('participante@catraca.dev');
});
afterAll(() => ctx.close());

const cancel = (eventId: string, headers: Headers = organizer) =>
  ctx.app.inject({ method: 'POST', url: `/api/organizer/events/${eventId}/cancel`, headers });

const later = (ms: number) => new Date(Date.now() + ms);
const gateway = (log = { error: vi.fn() }, repository: TicketsRepository = createTicketsRepository(ctx.db)) =>
  createGatewayProcessor(repository, log);

async function eventStatus(eventId: string) {
  const [row] = await ctx.db.select().from(events).where(eq(events.id, eventId));
  return row?.status;
}

const ticketsOf = async (eventId: string) => (await storedTickets()).filter((ticket) => ticket.eventId === eventId);
const countStatus = (list: { status: string }[], status: string) =>
  list.filter((ticket) => ticket.status === status).length;

/** Dispara metade das operações, o cancelamento e a outra metade, sem esperar entre elas. */
async function cancelAmid<T>(eventId: string, total: number, operation: (index: number) => Promise<T>) {
  const first = Array.from({ length: Math.floor(total / 3) }, (_, index) => operation(index));
  const cancellation = cancel(eventId);
  const rest = Array.from({ length: total - first.length }, (_, index) => operation(first.length + index));
  const [response, results] = await Promise.all([cancellation, Promise.all([...first, ...rest])]);
  expect(response.statusCode).toBe(200);
  return { summary: response.json<{ data: CancellationDto }>().data, results };
}

/** Um ingresso em cada situação: confirmado, com check-in, dois pendentes e um recusado. */
async function mixedEvent() {
  const eventId = await createEvent({ capacity: 10 });
  const confirmed = await bought(eventId, participant, '0001');
  const checkedIn = await bought(eventId, participant, '0001');
  const declined = await bought(eventId, participant, '0002');
  await gateway().processDue(later(5_000));
  const slow = await bought(eventId, participant, '0003');
  const slowDeclined = await bought(eventId, participant, '0004');
  const checkedInAt = new Date();
  await ctx.db.update(tickets).set({ checkedInAt }).where(eq(tickets.id, checkedIn.ticketId));
  const all = [confirmed, checkedIn, declined, slow, slowDeclined];
  const statuses = () => Promise.all(all.map((purchase) => statusOf(purchase.ticketId)));
  return { eventId, checkedIn, checkedInAt, statuses };
}

const AFTER_CANCEL = ['refunded', 'refunded', 'declined', 'cancelled', 'cancelled'];

describe('cancelamento de evento', () => {
  it('estorna os confirmados, cancela os pendentes e preserva o recusado e o check-in', async () => {
    const { eventId, checkedIn, checkedInAt, statuses } = await mixedEvent();
    const other = await createEvent();
    const untouched = await bought(other, participant, '0001');

    const response = await cancel(eventId);

    expect(response.statusCode).toBe(200);
    expect(response.json<Body<CancellationDto>>().data).toEqual({
      id: eventId,
      status: 'cancelled',
      refunded: 2,
      cancelled: 2,
    });
    expect(await eventStatus(eventId)).toBe('cancelled');
    expect(await statuses()).toEqual(AFTER_CANCEL);
    const stored = (await storedTickets()).find((ticket) => ticket.id === checkedIn.ticketId);
    expect(stored?.checkedInAt).toEqual(checkedInAt);
    expect(await eventStatus(other)).toBe('published');
    expect(await statusOf(untouched.ticketId)).toBe('pending');
  });

  it('não é desfeito pela resposta tardia do gateway, que encerra os jobs', async () => {
    const { eventId, statuses } = await mixedEvent();
    await cancel(eventId);

    await gateway().processDue(later(60_000));

    expect(await statuses()).toEqual(AFTER_CANCEL);
    expect((await storedJobs()).filter((job) => job.processedAt === null)).toEqual([]);
  });

  it('tira o evento da vitrine e da venda', async () => {
    const eventId = await createEvent();
    await cancel(eventId);

    const showcase = await ctx.app.inject({ method: 'GET', url: '/api/events' });

    expect(showcase.json<{ data: unknown[] }>().data).toEqual([]);
    expect((await buy(eventId, participant)).statusCode).toBe(404);
    expect(await storedTickets()).toEqual([]);
  });

  it('cancela também o evento publicado cujo início já passou', async () => {
    const eventId = await createEvent();
    await ctx.db.update(events).set({ startsAt: new Date('2000-01-01T00:00:00Z') }).where(eq(events.id, eventId));

    expect((await cancel(eventId)).statusCode).toBe(200);
  });

  it.each([
    ['rascunho', false, 'EVENT_NOT_PUBLISHED'],
    ['já cancelado', true, 'EVENT_ALREADY_CANCELLED'],
  ] as const)('responde 409 para evento %s', async (_label, publish, code) => {
    const eventId = await createEvent({}, publish);
    if (publish) await cancel(eventId);
    const before = await eventStatus(eventId);

    const response = await cancel(eventId);

    expect(response.statusCode).toBe(409);
    expect(response.json<Body<never>>().errors?.map((error) => error.code)).toEqual([code]);
    expect(await eventStatus(eventId)).toBe(before);
  });

  it('nega quem não é o dono, sem dados e sem alterar nada', async () => {
    const eventId = await createEvent();
    const { ticketId } = await bought(eventId, participant);
    const cases: [Headers, string, number][] = [
      [await ctx.loginAs('organizador.b@catraca.dev'), eventId, 404],
      [participant, eventId, 403],
      [{}, eventId, 401],
      [organizer, 'evt_inexistente', 404],
    ];

    for (const [headers, id, status] of cases) {
      const response = await cancel(id, headers);
      expect(response.statusCode).toBe(status);
      expect(response.json<Body<never>>().data).toBeUndefined();
    }
    expect(await eventStatus(eventId)).toBe('published');
    expect(await statusOf(ticketId)).toBe('pending');
  });
});

describe('cancelamento simultâneo', () => {
  it('a outro cancelamento: exatamente um responde 200', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const eventId = await createEvent();

      const responses = await Promise.all(Array.from({ length: 10 }, () => cancel(eventId)));

      const statuses = responses.map((response) => response.statusCode).sort();
      expect(statuses).toEqual([200, ...Array.from({ length: 9 }, () => 409)]);
    }
  });

  it('a compras: não sobra ingresso pendente nem confirmado', async () => {
    const answers: number[] = [];
    for (let round = 0; round < ROUNDS; round += 1) {
      const eventId = await createEvent({ capacity: 100 });

      const { summary, results } = await cancelAmid(eventId, BURST, () =>
        buy(eventId, participant, { cardNumber: card('0001') }),
      );

      answers.push(...results.map((response) => response.statusCode));
      const sold = results.filter((response) => response.statusCode === 201);
      const ids = sold.map((response) => response.json<{ data: PurchaseDto }>().data.ticketId);
      await gateway().processDue(later(60_000));
      const stored = await ticketsOf(eventId);
      expect(stored.map((ticket) => ticket.id).sort()).toEqual(ids.sort());
      expect(countStatus(stored, 'cancelled')).toBe(sold.length);
      expect(summary.cancelled).toBe(sold.length);
    }
    // Sem as duas respostas, a corrida não teria sido exercitada.
    expect([...new Set(answers)].sort()).toEqual([201, 404]);
  });

  it('ao processamento do gateway: nenhuma resposta sobrevive ao cancelamento', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const eventId = await createEvent({ capacity: 30 });
      for (let index = 0; index < 20; index += 1) await bought(eventId, participant, index % 5 ? '0001' : '0002');
      const repository = createTicketsRepository(ctx.db);
      let settled = 0;
      let cancellation: ReturnType<typeof cancel> | undefined;
      const log = { error: vi.fn() };
      // O cancelamento entra no meio do ciclo, com jobs já resolvidos e outros por resolver.
      const processor = gateway(log, {
        ...repository,
        settleJob(job, now) {
          settled += 1;
          if (settled === 8) cancellation = cancel(eventId);
          return repository.settleJob(job, now);
        },
      });

      await processor.processDue(later(60_000));
      const response = await cancellation;

      expect(response?.statusCode).toBe(200);
      const summary = response?.json<{ data: CancellationDto }>().data;
      const stored = await ticketsOf(eventId);
      expect(countStatus(stored, 'pending') + countStatus(stored, 'confirmed')).toBe(0);
      expect(countStatus(stored, 'refunded')).toBe(summary?.refunded);
      expect(countStatus(stored, 'cancelled')).toBe(summary?.cancelled);
      expect(summary?.refunded).toBeGreaterThan(0);
      expect(log.error).not.toHaveBeenCalled();
      expect((await storedJobs()).filter((job) => job.processedAt === null)).toEqual([]);
    }
  });

  it('a check-ins: a entrada só fica marcada em quem foi liberado', async () => {
    const outcomes = new Set<string | undefined>();
    for (let round = 0; round < ROUNDS; round += 1) {
      const eventId = await createEvent({ capacity: 30 });
      const sold: PurchaseDto[] = [];
      for (let index = 0; index < 12; index += 1) sold.push(await bought(eventId, participant));
      await gateway().processDue(later(5_000));
      const url = `/api/organizer/events/${eventId}/checkins`;

      const { results } = await cancelAmid(eventId, sold.length, (index) =>
        ctx.app.inject({ method: 'POST', url, headers: organizer, payload: { code: sold[index]?.code } }),
      );

      const stored = await ticketsOf(eventId);
      results.forEach((response, index) => {
        const outcome = response.json<Body<CheckInDto>>().data?.outcome;
        const ticket = stored.find((item) => item.id === sold[index]?.ticketId);
        outcomes.add(outcome);
        expect(ticket?.status).toBe('refunded');
        expect(ticket?.checkedInAt !== null).toBe(outcome === 'granted');
      });
    }
    expect([...outcomes].sort()).toEqual(['event_cancelled', 'granted']);
  });
});
