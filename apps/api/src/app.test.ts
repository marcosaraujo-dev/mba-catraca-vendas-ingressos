import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from './test/helpers.js';

let ctx: TestApp;

beforeAll(async () => {
  const webDist = mkdtempSync(join(tmpdir(), 'catraca-web-'));
  writeFileSync(join(webDist, 'index.html'), '<title>Catraca</title>');
  ctx = await createTestApp({ webDist });
});
afterAll(() => ctx.close());

const get = (url: string) => ctx.app.inject({ method: 'GET', url });

describe('aplicação', () => {
  it('responde o healthcheck com o banco no ar', async () => {
    expect((await get('/api/health')).statusCode).toBe(200);
  });

  it('entrega a aplicação web na raiz e nas rotas do cliente', async () => {
    for (const url of ['/', '/entrar', '/organizador/eventos']) {
      const response = await get(url);

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain('Catraca');
    }
  });

  it('responde 404 em JSON para rota de API desconhecida', async () => {
    for (const url of ['/api', '/api/nao-existe']) {
      const response = await get(url);

      expect(response.statusCode).toBe(404);
      expect(response.json<{ success: boolean }>().success).toBe(false);
    }
  });
});
