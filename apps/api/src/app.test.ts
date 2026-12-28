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
  // Rota só de teste, para exercitar parâmetros antes de existir uma real.
  ctx.app.get('/api/sonda/:id', () => ({}));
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

describe('byte NUL na entrada', () => {
  const nul = String.fromCharCode(0);

  it('entrega a aplicação em endereço de tela, sem JSON cru', async () => {
    for (const url of ['/organizador/eventos/%00', '/organizador/eventos/a%00b', '/?q=%00']) {
      const response = await get(url);

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain('Catraca');
    }
  });

  it('não entrega a aplicação em rota de API com o prefixo codificado', async () => {
    expect((await get('/%61pi/sonda/a%00b')).statusCode).toBe(422);
    expect((await get('/%61pi/sonda/a?q=%00')).statusCode).toBe(422);
  });

  it('trata o prefixo codificado como API, casando ou não com uma rota', async () => {
    expect((await get('/%61pi/inexistente?x=%00')).statusCode).toBe(422);
    expect((await get('/%61pi/inexistente')).headers['content-type']).toContain('application/json');
    await ctx.reset();
    const headers = await ctx.loginAs('organizador.a@catraca.dev');
    const me = await ctx.app.inject({ method: 'GET', url: '/%61pi/organizer/me', headers });

    expect(me.statusCode).toBe(200);
  });

  it('responde 422 no corpo, apontando o campo', async () => {
    const requests = [
      { url: '/api/auth/signup', payload: { name: `a${nul}b`, email: 'nul@teste.dev', password: 'segredo1' } },
      { url: '/api/auth/login', payload: { email: `a${nul}@x.dev`, password: 'segredo1' } },
    ];
    for (const request of requests) {
      const response = await ctx.app.inject({ method: 'POST', ...request });

      expect(response.statusCode).toBe(422);
      expect(response.json<{ errors: { code: string }[] }>().errors[0]?.code).toBe('INVALID_CHARACTER');
    }
  });

  it('responde 422 em parâmetros de rota e de consulta de qualquer rota', async () => {
    expect((await get('/api/sonda/a%00b')).statusCode).toBe(422);
    expect((await get('/api/sonda/a?q=%00')).statusCode).toBe(422);
    expect((await get('/api/sonda/a?q=ok')).statusCode).toBe(200);
  });
});
