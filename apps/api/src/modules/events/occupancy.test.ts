import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestApp, type TestApp } from '../../test/helpers.js';
import type { EventDto } from './events.service.js';

const OCCUPIED = 3;

// Simula a contagem que a F03 vai implementar, para provar que edição e vitrine a usam.
vi.mock('./occupancy.repository.js', () => ({
  countOccupiedSeats: (_executor: unknown, ids: string[]) => Promise.resolve(new Map(ids.map((id) => [id, OCCUPIED]))),
}));

let ctx: TestApp;

beforeAll(async () => {
  ctx = await createTestApp();
  await ctx.reset();
});
afterAll(() => ctx.close());

const event = {
  name: 'Show',
  venue: 'Bar',
  startsAt: '2030-01-01T20:00:00-03:00',
  capacity: 5,
  priceCents: 100,
};

describe('vagas ocupadas', () => {
  it('limitam a redução da lotação e descontam as vagas da vitrine', async () => {
    const headers = await ctx.loginAs('organizador.a@catraca.dev');
    const base = '/api/organizer/events';
    const created = await ctx.app.inject({ method: 'POST', url: base, headers, payload: event });
    const url = `${base}/${created.json<{ data: EventDto }>().data.id}`;
    const update = (capacity: number) =>
      ctx.app.inject({ method: 'PUT', url, headers, payload: { ...event, capacity } });

    const below = await update(OCCUPIED - 1);
    expect(below.statusCode).toBe(422);
    expect(below.json<{ errors: { field: string }[] }>().errors[0]?.field).toBe('capacity');

    expect((await update(OCCUPIED)).statusCode).toBe(200);
    await ctx.app.inject({ method: 'POST', url: `${url}/publish`, headers });
    const list = await ctx.app.inject({ method: 'GET', url: '/api/events' });
    expect(list.json<{ data: { availableSeats: number }[] }>().data[0]?.availableSeats).toBe(0);
  });
});
