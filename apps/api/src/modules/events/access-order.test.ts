import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../../test/helpers.js';
import { salesDriver, type Headers } from '../../test/sales.js';

let ctx: TestApp;
const sales = salesDriver(() => ctx);

beforeAll(async () => {
  ctx = await createTestApp();
});
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

const BROKEN = [
  { name: 'JSON quebrado', type: 'application/json', payload: '{', status: 422 },
  { name: 'XML', type: 'application/xml', payload: '<a/>', status: 415 },
  { name: 'grande demais', type: 'application/json', payload: JSON.stringify('a'.repeat(2_000_000)), status: 413 },
];

const ROUTES = [
  { method: 'PUT', path: '' },
  { method: 'POST', path: '/publish' },
  { method: 'POST', path: '/checkins' },
  { method: 'POST', path: '/cancel' },
] as const;

describe.each(BROKEN)('corpo ilegível: $name', ({ type, payload, status }) => {
  const send = (method: 'POST' | 'PUT', url: string, headers: Headers = {}) =>
    ctx.app.inject({ method, url, headers: { ...headers, 'content-type': type }, payload });

  it('responde sessão, papel e posse antes do corpo', async () => {
    const eventId = await sales.createEvent();
    const participant = await ctx.loginAs('participante@catraca.dev');
    const other = await ctx.loginAs('organizador.b@catraca.dev');
    const owner = await ctx.loginAs('organizador.a@catraca.dev');

    for (const { method, path } of ROUTES) {
      const url = `/api/organizer/events/${eventId}${path}`;

      expect((await send(method, url)).statusCode).toBe(401);
      expect((await send(method, url, participant)).statusCode).toBe(403);
      expect((await send(method, url, other)).statusCode).toBe(404);
      expect((await send(method, url, owner)).statusCode).toBe(status);
    }
  });

  it('responde 401 e 403 antes do corpo na criação e na compra', async () => {
    const participant = await ctx.loginAs('participante@catraca.dev');
    const owner = await ctx.loginAs('organizador.a@catraca.dev');

    expect((await send('POST', '/api/organizer/events')).statusCode).toBe(401);
    expect((await send('POST', '/api/organizer/events', participant)).statusCode).toBe(403);
    expect((await send('POST', '/api/events/evt_x/purchases')).statusCode).toBe(401);
    expect((await send('POST', '/api/events/evt_x/purchases', owner)).statusCode).toBe(403);
  });
});

describe('publicar evento cancelado', () => {
  it('responde 409 citando o cancelamento', async () => {
    const headers = await ctx.loginAs('organizador.a@catraca.dev');
    const eventId = await sales.createEvent();
    const url = `/api/organizer/events/${eventId}`;
    await ctx.app.inject({ method: 'POST', url: `${url}/cancel`, headers });

    const response = await ctx.app.inject({ method: 'POST', url: `${url}/publish`, headers });

    expect(response.statusCode).toBe(409);
    expect(response.json<{ errors: { code: string; message: string }[] }>().errors).toEqual([
      { code: 'EVENT_CANCELLED', message: 'Este evento foi cancelado e não pode ser publicado.' },
    ]);
  });
});
