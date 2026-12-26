import { sql } from 'drizzle-orm';
import { Writable } from 'node:stream';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../test/helpers.js';
import { loggerOptions } from './logger.js';

const HASH = /[0-9a-f]{32}:[0-9a-f]{128}/;
const lines: string[] = [];
const stream = new Writable({
  write(chunk: Buffer, _encoding, done) {
    lines.push(chunk.toString());
    done();
  },
});

let ctx: TestApp;

beforeAll(async () => {
  ctx = await createTestApp({ logger: { ...loggerOptions, level: 'info', stream } });
});
beforeEach(async () => {
  await ctx.reset();
  lines.length = 0;
});
afterAll(async () => {
  await ctx.db.execute(sql`alter table users drop constraint if exists falha_forcada`);
  await ctx.close();
});

const errorLog = () => lines.filter((line) => (JSON.parse(line) as { level: number }).level >= 50).join('');

describe('log de falha do banco', () => {
  it('não contém parâmetros da query, mas mantém código e mensagem', async () => {
    await ctx.db.execute(sql`alter table users add constraint falha_forcada check (name <> 'Falha')`);

    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { name: 'Falha', email: 'segredo@teste.dev', password: 'segredo1' },
    });

    expect(response.statusCode).toBe(500);
    const log = errorLog();
    expect(log).toContain('23514');
    expect(log).toContain('falha_forcada');
    expect(log).not.toContain('segredo@teste.dev');
    expect(log).not.toContain('params');
    expect(log).not.toMatch(HASH);
  });

  it('omite o valor citado pelo banco, inclusive quando o erro é passado direto ao logger', async () => {
    const error: unknown = await ctx.db
      .execute(sql`select ${'segredo@teste.dev'}::integer`)
      .catch((reason: unknown) => reason);

    ctx.app.log.error(error);
    ctx.app.log.error({ error }, 'falha');

    const log = errorLog();
    expect(log).toContain('22P02');
    expect(log).toContain('invalid input syntax for type integer');
    expect(log).not.toContain('segredo@teste.dev');
  });

  it('não repete a mensagem original em `msg` quando o log não traz texto', async () => {
    const error: unknown = await ctx.db
      .execute(sql`select ${'segredo@teste.dev'}::integer`)
      .catch((reason: unknown) => reason);

    ctx.app.log.error({ err: error });
    ctx.app.log.child({ modulo: 'teste' }).error({ error });

    const log = errorLog();
    expect(log).toContain('22P02');
    expect(log).not.toContain('segredo@teste.dev');
    expect(log).not.toContain('params');
  });
});
