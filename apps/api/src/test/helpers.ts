import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { buildApp, type AppOptions } from '../app.js';
import { createDb, runMigrations, type Db } from '../db/client.js';
import { seed, SEED_PASSWORD } from '../db/seed.js';
import { loadConfig } from '../shared/config.js';

export interface TestApp {
  app: FastifyInstance;
  db: Db;
  /** Esvazia todas as tabelas e roda a seed. */
  reset(): Promise<void>;
  /** Abre sessão e devolve o cabeçalho `cookie` para usar em `app.inject`. */
  loginAs(email: string, password?: string): Promise<{ cookie: string }>;
  close(): Promise<void>;
}

async function truncateAll(db: Db) {
  const { rows } = await db.execute<{ tablename: string }>(
    sql`select tablename from pg_tables where schemaname = 'public'`,
  );
  const tables = rows.map((row) => `"${row.tablename}"`).join(', ');
  await db.execute(sql.raw(`truncate table ${tables} cascade`));
}

export const sessionCookie = (header: string | string[] | undefined) => String(header).split(';')[0] ?? '';

/** Aplicação real sobre o PostgreSQL descartável dos gates. */
export async function createTestApp(options: Partial<Omit<AppOptions, 'db'>> = {}): Promise<TestApp> {
  const { db, pool } = createDb(loadConfig().databaseUrl);
  await runMigrations(db);
  const app = await buildApp({ db, ...options });

  return {
    app,
    db,
    async reset() {
      await truncateAll(db);
      await seed(db);
    },
    async loginAs(email, password = SEED_PASSWORD) {
      const response = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
      if (response.statusCode !== 200) throw new Error(`Login falhou para ${email}: ${response.statusCode}`);
      return { cookie: sessionCookie(response.headers['set-cookie']) };
    },
    async close() {
      await app.close();
      await pool.end();
    },
  };
}
