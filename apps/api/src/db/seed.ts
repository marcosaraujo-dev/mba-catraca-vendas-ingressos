import { newId } from '../shared/ids.js';
import { hashPassword } from '../shared/password.js';
import type { Db } from './client.js';
import { users } from './schema.js';

/** Senha de demonstração das contas da seed (documentada no README). */
export const SEED_PASSWORD = 'catraca123';

export const SEED_ACCOUNTS = [
  { name: 'Organizador A', email: 'organizador.a@catraca.dev', role: 'organizer' },
  { name: 'Organizador B', email: 'organizador.b@catraca.dev', role: 'organizer' },
  { name: 'Participante', email: 'participante@catraca.dev', role: 'participant' },
] as const;

/** Idempotente: insere só o que falta. */
export async function seed(db: Db): Promise<void> {
  const rows = await Promise.all(
    SEED_ACCOUNTS.map(async (account) => ({
      ...account,
      id: newId('usr'),
      passwordHash: await hashPassword(SEED_PASSWORD),
    })),
  );
  await db.insert(users).values(rows).onConflictDoNothing({ target: users.email });
}
