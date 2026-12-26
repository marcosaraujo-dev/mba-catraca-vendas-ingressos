import { and, eq, gt } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { sessions, users } from '../../db/schema.js';
import type { Role, SessionUser } from '../../shared/session-user.js';

export interface NewUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface Credentials {
  user: SessionUser;
  passwordHash: string;
}

export interface AuthRepository {
  /** Devolve `null` quando o e-mail já existe. */
  insertUser(user: NewUser): Promise<SessionUser | null>;
  findCredentials(email: string): Promise<Credentials | null>;
  insertSession(tokenHash: string, userId: string, expiresAt: Date): Promise<void>;
  findSessionUser(tokenHash: string, now: Date): Promise<SessionUser | null>;
  deleteSession(tokenHash: string): Promise<void>;
}

const publicColumns = { id: users.id, name: users.name, email: users.email, role: users.role };

export function createAuthRepository(db: Db): AuthRepository {
  return {
    async insertUser(user) {
      const [row] = await db
        .insert(users)
        .values(user)
        .onConflictDoNothing({ target: users.email })
        .returning(publicColumns);
      return row ?? null;
    },

    async findCredentials(email) {
      const [row] = await db
        .select({ ...publicColumns, passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.email, email));
      if (!row) return null;
      const { passwordHash, ...user } = row;
      return { user, passwordHash };
    },

    async insertSession(tokenHash, userId, expiresAt) {
      await db.insert(sessions).values({ tokenHash, userId, expiresAt });
    },

    async findSessionUser(tokenHash, now) {
      const [row] = await db
        .select(publicColumns)
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)));
      return row ?? null;
    },

    async deleteSession(tokenHash) {
      await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
    },
  };
}
