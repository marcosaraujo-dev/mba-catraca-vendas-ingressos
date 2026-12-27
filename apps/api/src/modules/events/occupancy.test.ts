import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { tickets } from '../../db/schema.js';
import { createTestApp, type TestApp } from '../../test/helpers.js';
import { eventPayload, salesDriver } from '../../test/sales.js';
import type { TicketStatus } from '../tickets/tickets.types.js';
import { countOccupiedSeats } from './occupancy.repository.js';

let ctx: TestApp;
const { createEvent, bought, availableSeats } = salesDriver(() => ctx);

beforeAll(async () => {
  ctx = await createTestApp();
  await ctx.reset();
});
afterAll(() => ctx.close());

const STATUSES: TicketStatus[] = ['pending', 'confirmed', 'declined', 'cancelled', 'refunded'];

describe('vagas ocupadas', () => {
  it('conta só pendentes e confirmados, limita a redução da lotação e desconta da vitrine', async () => {
    const eventId = await createEvent();
    const empty = await createEvent();
    const participant = await ctx.loginAs('participante@catraca.dev');
    for (const status of STATUSES) {
      const { ticketId } = await bought(eventId, participant);
      await ctx.db.update(tickets).set({ status }).where(eq(tickets.id, ticketId));
    }
    const headers = await ctx.loginAs('organizador.a@catraca.dev');
    const url = `/api/organizer/events/${eventId}`;
    const update = (capacity: number) =>
      ctx.app.inject({ method: 'PUT', url, headers, payload: { ...eventPayload, capacity } });

    expect(await countOccupiedSeats(ctx.db, [eventId, empty])).toEqual(new Map([[eventId, 2]]));
    const below = await update(1);
    expect(below.statusCode).toBe(422);
    expect(below.json<{ errors: { field: string }[] }>().errors[0]?.field).toBe('capacity');

    expect((await update(2)).statusCode).toBe(200);
    expect(await availableSeats(eventId)).toBe(0);
    expect((await update(4)).statusCode).toBe(200);
    expect(await availableSeats(eventId)).toBe(2);
    expect(await availableSeats(empty)).toBe(eventPayload.capacity);
  });
});
