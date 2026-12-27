import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { events, tickets, users } from '../../db/schema.js';
import { createTestApp, type TestApp } from '../../test/helpers.js';
import { salesDriver, type Body, type Headers } from '../../test/sales.js';
import type { CheckInDto } from './checkin.service.js';

const BURST = 20;
const ROUNDS = 5;

let ctx: TestApp;
let organizer: Headers;
let participant: Headers;
let eventId: string;
const { createEvent, bought, storedTickets } = salesDriver(() => ctx);

beforeAll(async () => {
  ctx = await createTestApp();
});
beforeEach(async () => {
  await ctx.reset();
  organizer = await ctx.loginAs('organizador.a@catraca.dev');
  participant = await ctx.loginAs('participante@catraca.dev');
  eventId = await createEvent({ capacity: 10 });
});
afterAll(() => ctx.close());

type TicketChanges = Partial<typeof tickets.$inferInsert>;

/** Compra um ingresso e o deixa no estado pedido, sem esperar o gateway. */
async function ticketWith(changes: TicketChanges = { status: 'confirmed' }, event = eventId) {
  const { ticketId, code } = await bought(event, participant);
  await ctx.db.update(tickets).set(changes).where(eq(tickets.id, ticketId));
  return { ticketId, code };
}

const read = (payload: object, headers: Headers = organizer, id = eventId) =>
  ctx.app.inject({ method: 'POST', url: `/api/organizer/events/${id}/checkins`, headers, payload });

async function outcomeOf(code: string) {
  const response = await read({ code });
  expect(response.statusCode).toBe(200);
  return response.json<Body<CheckInDto>>().data;
}

const cancelEvent = () => ctx.db.update(events).set({ status: 'cancelled' }).where(eq(events.id, eventId));
const checkIns = async () => (await storedTickets()).map((ticket) => ticket.checkedInAt).filter(Boolean);

const INVALID = { outcome: 'invalid_for_event', message: 'Ingresso inválido para este evento' };
const CANCELLED = { outcome: 'event_cancelled', message: 'Evento cancelado' };
const NOT_CONFIRMED = { outcome: 'not_confirmed', message: 'Ingresso não confirmado' };
const USED = { outcome: 'already_used', message: 'Ingresso já utilizado' };
const GRANTED = { outcome: 'granted', message: 'Entrada liberada' };

describe('check-in', () => {
  it('libera a entrada uma única vez, ignorando maiúsculas e espaços nas pontas', async () => {
    const { code } = await ticketWith();

    expect(await outcomeOf(`  ${code.toLowerCase()}  `)).toEqual(GRANTED);
    const marked = await checkIns();
    expect(marked).toHaveLength(1);
    expect(await outcomeOf(code)).toEqual(USED);
    expect(await outcomeOf(` ${code.toLowerCase()} `)).toEqual(USED);
    expect(await checkIns()).toEqual(marked);
  });

  it.each(['pending', 'declined', 'cancelled', 'refunded'] as const)('recusa ingresso %s', async (status) => {
    const { code } = await ticketWith({ status });

    expect(await outcomeOf(code)).toEqual(NOT_CONFIRMED);
    expect(await checkIns()).toEqual([]);
  });

  it('confere a confirmação antes do uso anterior', async () => {
    const { code } = await ticketWith({ status: 'refunded', checkedInAt: new Date() });

    expect(await outcomeOf(code)).toEqual(NOT_CONFIRMED);
  });

  it('trata como inválido o que não é um código deste evento', async () => {
    const otherOfA = await ticketWith(undefined, await createEvent());
    const eventOfB = await createEvent();
    const [ownerB] = await ctx.db.select().from(users).where(eq(users.email, 'organizador.b@catraca.dev'));
    const ofB = await ticketWith(undefined, eventOfB);
    await ctx.db.update(events).set({ organizerId: ownerB?.id }).where(eq(events.id, eventOfB));

    for (const code of ['ZZZZZZZZ', 'um texto qualquer', 'A'.repeat(500), 'ſ'.repeat(8), otherOfA.code, ofB.code]) {
      expect(await outcomeOf(code)).toEqual(INVALID);
    }
    expect(await checkIns()).toEqual([]);
  });

  it('em evento cancelado, só o código do próprio evento responde "Evento cancelado"', async () => {
    const confirmed = await ticketWith();
    const pending = await ticketWith({ status: 'pending' });
    const used = await ticketWith({ status: 'confirmed', checkedInAt: new Date() });
    const other = await ticketWith(undefined, await createEvent());
    await cancelEvent();

    for (const { code } of [confirmed, pending, used]) expect(await outcomeOf(code)).toEqual(CANCELLED);
    expect(await outcomeOf(other.code)).toEqual(INVALID);
    expect(await outcomeOf('ZZZZZZZZ')).toEqual(INVALID);
    expect(await checkIns()).toHaveLength(1);
  });

  it('em leituras simultâneas do mesmo código, libera exatamente uma', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { ticketId, code } = await ticketWith();

      const responses = await Promise.all(Array.from({ length: BURST }, () => read({ code })));

      const outcomes = responses.map((response) => response.json<Body<CheckInDto>>().data?.outcome);
      expect(outcomes.filter((outcome) => outcome === 'granted')).toHaveLength(1);
      expect(outcomes.filter((outcome) => outcome === 'already_used')).toHaveLength(BURST - 1);
      const [stored] = await ctx.db.select().from(tickets).where(eq(tickets.id, ticketId));
      expect(stored?.checkedInAt).toBeInstanceOf(Date);
    }
  });
});

describe('acesso ao check-in', () => {
  it.each([{}, { code: '' }, { code: '   ' }, { code: 12345678 }, { code: null }])(
    'responde 422 para o corpo %j',
    async (payload) => {
      await ticketWith();

      const response = await read(payload);

      expect(response.statusCode).toBe(422);
      expect(response.json<Body<never>>().errors).toEqual([
        { field: 'code', code: 'VALIDATION_ERROR', message: 'Informe o código do ingresso.' },
      ]);
      expect(await checkIns()).toEqual([]);
    },
  );

  it('nega quem não é o dono, com código válido ou corpo inválido, sem marcar nada', async () => {
    const { code } = await ticketWith();
    const organizerB = await ctx.loginAs('organizador.b@catraca.dev');
    const cases: [Headers, number][] = [
      [organizerB, 404],
      [participant, 403],
      [{}, 401],
    ];

    for (const [headers, status] of cases) {
      for (const payload of [{ code }, {}]) {
        const response = await read(payload, headers);
        expect(response.statusCode).toBe(status);
        expect(response.json<Body<never>>().data).toBeUndefined();
      }
    }
    expect((await read({ code }, organizer, 'evt_inexistente')).statusCode).toBe(404);
    expect((await read({}, organizer, 'evt_inexistente')).statusCode).toBe(404);
    expect(await checkIns()).toEqual([]);
  });
});
