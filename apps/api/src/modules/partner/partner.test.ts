import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { tickets } from '../../db/schema.js';
import { createTestApp, type TestApp } from '../../test/helpers.js';

const KEY = 'catraca-partner-key';
const NUL_ID = 'a%00b';

let ctx: TestApp;

beforeAll(async () => {
  ctx = await createTestApp();
});
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

const routes = [
  ['GET', '/api/partner/events'],
  ['POST', '/api/partner/events/evt_inexistente/purchases'],
  ['GET', '/api/partner/tickets/tkt_inexistente'],
  ['POST', `/api/partner/events/${NUL_ID}/purchases`],
  ['GET', `/api/partner/tickets/${NUL_ID}`],
] as const;

describe('chave de parceiro', () => {
  it.each([
    ['ausente', {}],
    ['vazia', { 'x-api-key': '' }],
    ['errada', { 'x-api-key': 'outra-chave' }],
    ['prefixo da correta', { 'x-api-key': KEY.slice(0, -1) }],
  ])('responde 401 com chave %s, antes de qualquer outra validação', async (_case, headers) => {
    const bodies = [
      { 'content-type': 'application/json', payload: '{quebrado' },
      { 'content-type': 'text/plain', payload: 'texto' },
    ];
    for (const [method, url] of routes) {
      for (const { payload, ...contentType } of bodies) {
        const response = await ctx.app.inject({ method, url, headers: { ...headers, ...contentType }, payload });

        expect(response.statusCode).toBe(401);
        expect(response.json()).toEqual({ error: 'unauthorized' });
      }
    }
    expect(await ctx.db.select().from(tickets)).toEqual([]);
  });
});
