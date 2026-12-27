import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed, SEED_ACCOUNTS } from '../../db/seed.js';
import { sessions, users } from '../../db/schema.js';
import { createTestApp, sessionCookie, type TestApp } from '../../test/helpers.js';

interface Body {
  success: boolean;
  data?: { id: string; email: string; role: string };
  errors?: { field?: string; code: string; message: string }[];
}

let ctx: TestApp;

beforeAll(async () => {
  ctx = await createTestApp();
});
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

const newAccount = { name: 'Maria', email: 'Maria@Teste.dev', password: 'segredo1' };

const signup = (payload: object) => ctx.app.inject({ method: 'POST', url: '/api/auth/signup', payload });
const login = (email: string, password: string) =>
  ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
const get = (url: string, headers: Record<string, string> = {}) => ctx.app.inject({ method: 'GET', url, headers });

describe('cadastro', () => {
  it('cria participante, grava e-mail em minúsculas e abre sessão', async () => {
    const response = await signup(newAccount);

    expect(response.statusCode).toBe(201);
    expect(response.json<Body>().data).toMatchObject({ email: 'maria@teste.dev', role: 'participant' });
    const cookie = String(response.headers['set-cookie']);
    expect(cookie).toContain('catraca_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    const me = await get('/api/auth/me', { cookie: sessionCookie(cookie) });
    expect(me.statusCode).toBe(200);
  });

  it('ignora o papel enviado pelo cliente', async () => {
    const response = await signup({ ...newAccount, role: 'organizer' });

    expect(response.statusCode).toBe(201);
    expect(response.json<Body>().data?.role).toBe('participant');
  });

  it('não guarda a senha nem o token em claro', async () => {
    const response = await signup(newAccount);
    const token = sessionCookie(response.headers['set-cookie']).split('=')[1];

    const [user] = await ctx.db.select().from(users).where(eq(users.email, 'maria@teste.dev'));
    const stored = await ctx.db.select().from(sessions);
    expect(user?.passwordHash).not.toContain(newAccount.password);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.tokenHash).not.toBe(token);
  });

  it('devolve todos os erros de uma vez', async () => {
    for (const payload of [{}, { name: ' ', email: 'x', password: '123' }]) {
      const response = await signup(payload);

      expect(response.statusCode).toBe(422);
      const fields = response.json<Body>().errors?.map((error) => error.field);
      expect(fields?.sort()).toEqual(['email', 'name', 'password']);
    }
  });

  it('trata corpo ausente ou vazio como formulário vazio e rejeita JSON malformado', async () => {
    const headers = { 'content-type': 'application/json' };
    const absent = await ctx.app.inject({ method: 'POST', url: '/api/auth/signup' });
    const empty = await ctx.app.inject({ method: 'POST', url: '/api/auth/signup', headers, payload: '' });
    const broken = await ctx.app.inject({ method: 'POST', url: '/api/auth/signup', headers, payload: '{' });

    expect(absent.json<Body>().errors).toHaveLength(3);
    expect(empty.json<Body>().errors).toHaveLength(3);
    expect(broken.statusCode).toBe(422);
    expect(broken.json<Body>().errors?.[0]?.code).toBe('INVALID_BODY');
  });

  it('rejeita e-mail repetido com outra caixa', async () => {
    await signup(newAccount);

    const response = await signup({ ...newAccount, email: 'MARIA@teste.DEV' });

    expect(response.statusCode).toBe(409);
    expect(response.json<Body>().errors?.[0]).toMatchObject({ field: 'email', code: 'EMAIL_DUPLICATE' });
  });
});

describe('cadastro atômico (P01)', () => {
  it('não deixa a conta criada quando a sessão falha, e a repetição funciona', async () => {
    await ctx.db.execute(sql`alter table sessions rename to sessions_off`);
    try {
      expect((await signup(newAccount)).statusCode).toBe(500);
      expect(await ctx.db.select().from(users)).toHaveLength(SEED_ACCOUNTS.length);
    } finally {
      await ctx.db.execute(sql`alter table sessions_off rename to sessions`);
    }

    expect((await signup(newAccount)).statusCode).toBe(201);
  });
});

describe('tamanho do e-mail (P02)', () => {
  it('rejeita com 422 acima de 254 caracteres', async () => {
    for (const length of [255, 5000]) {
      const email = `${'a'.repeat(length - '@teste.dev'.length)}@teste.dev`;

      const response = await signup({ ...newAccount, email });

      expect(response.statusCode).toBe(422);
      expect(response.json<Body>().errors).toHaveLength(1);
      expect(response.json<Body>().errors?.[0]?.field).toBe('email');
    }
  });
});

describe('login e logout', () => {
  it('entra com as três contas da seed', async () => {
    for (const account of SEED_ACCOUNTS) {
      const response = await login(account.email.toUpperCase(), 'catraca123');

      expect(response.statusCode).toBe(200);
      expect(response.json<Body>().data?.role).toBe(account.role);
    }
  });

  it('responde igual para e-mail inexistente e senha errada', async () => {
    const unknown = await login('ninguem@teste.dev', 'catraca123');
    const wrong = await login('participante@catraca.dev', 'errada123');

    expect(unknown.statusCode).toBe(401);
    expect(wrong.statusCode).toBe(401);
    expect(unknown.json<Body>().errors).toEqual(wrong.json<Body>().errors);
    expect(wrong.json<Body>().errors?.[0]?.field).toBeUndefined();
  });

  it('invalida o cookie no servidor ao sair', async () => {
    const headers = await ctx.loginAs('participante@catraca.dev');

    const logout = await ctx.app.inject({ method: 'POST', url: '/api/auth/logout', headers });

    expect(logout.statusCode).toBe(200);
    expect((await get('/api/auth/me', headers)).statusCode).toBe(401);
  });

  it('recusa sessão expirada', async () => {
    const headers = await ctx.loginAs('participante@catraca.dev');
    await ctx.db.update(sessions).set({ expiresAt: new Date(0) });

    expect((await get('/api/auth/me', headers)).statusCode).toBe(401);
  });
});

describe('área do organizador', () => {
  it('responde 401 sem sessão, 403 ao participante e 200 ao organizador', async () => {
    const participant = await ctx.loginAs('participante@catraca.dev');
    const organizer = await ctx.loginAs('organizador.a@catraca.dev');

    expect((await get('/api/organizer/me')).statusCode).toBe(401);
    expect((await get('/api/organizer/me', participant)).statusCode).toBe(403);
    expect((await get('/api/organizer/me', organizer)).statusCode).toBe(200);
  });
});

describe('seed', () => {
  it('não duplica contas ao rodar de novo', async () => {
    await seed(ctx.db);
    await seed(ctx.db);

    expect(await ctx.db.select().from(users)).toHaveLength(SEED_ACCOUNTS.length);
  });
});
