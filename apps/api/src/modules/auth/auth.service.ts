import { createHash, randomBytes } from 'node:crypto';
import { newId } from '../../shared/ids.js';
import { hashPassword, verifyPassword } from '../../shared/password.js';
import { fail, ok, type Result } from '../../shared/result.js';
import type { SessionUser } from '../../shared/session-user.js';
import type { AuthRepository } from './auth.repository.js';
import type { LoginInput, SignupInput } from './auth.schemas.js';

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const TOKEN_BYTES = 32;

export interface OpenSession {
  user: SessionUser;
  token: string;
}

export interface AuthService {
  signup(input: SignupInput): Promise<Result<OpenSession>>;
  login(input: LoginInput): Promise<Result<OpenSession>>;
  logout(token: string): Promise<void>;
  authenticate(token: string): Promise<SessionUser | null>;
}

// O banco guarda só o hash do token.
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function createAuthService(repository: AuthRepository): AuthService {
  // Hash descartável: e-mail inexistente custa o mesmo que senha errada.
  const dummyHash = hashPassword(randomBytes(TOKEN_BYTES).toString('hex'));

  /** Token novo e o registro que vai para o banco. */
  function newSession() {
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
    return { token, record: { tokenHash: hashToken(token), expiresAt } };
  }

  async function openSession(user: SessionUser): Promise<OpenSession> {
    const { token, record } = newSession();
    await repository.insertSession(record.tokenHash, user.id, record.expiresAt);
    return { user, token };
  }

  return {
    async signup({ name, email, password }) {
      const account = {
        id: newId('usr'),
        name,
        email,
        passwordHash: await hashPassword(password),
        role: 'participant' as const,
      };
      const { token, record } = newSession();
      const user = await repository.insertUserWithSession(account, record);
      if (!user) {
        return fail('conflict', [{ field: 'email', code: 'EMAIL_DUPLICATE', message: 'E-mail já cadastrado.' }]);
      }
      return ok({ user, token });
    },

    async login({ email, password }) {
      const found = await repository.findCredentials(email);
      const matches = await verifyPassword(password, found?.passwordHash ?? (await dummyHash));
      if (!found || !matches) {
        return fail('unauthorized', [{ code: 'INVALID_CREDENTIALS', message: 'E-mail ou senha inválidos.' }]);
      }
      return ok(await openSession(found.user));
    },

    async logout(token) {
      await repository.deleteSession(hashToken(token));
    },

    authenticate(token) {
      return repository.findSessionUser(hashToken(token), new Date());
    },
  };
}
