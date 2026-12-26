import type { FastifyInstance, FastifyReply } from 'fastify';
import { parseInput, sendData, sendResult } from '../../shared/errors.js';
import { currentUser, requireOrganizer } from '../../shared/guards.js';
import type { Result } from '../../shared/result.js';
import { loginSchema, signupSchema } from './auth.schemas.js';
import { SESSION_TTL_SECONDS, type AuthService, type OpenSession } from './auth.service.js';

export const SESSION_COOKIE = 'catraca_session';

// Sem `Secure`: o produto roda em HTTP local.
const cookieOptions = { path: '/', httpOnly: true, sameSite: 'lax' } as const;

function sendSession(reply: FastifyReply, result: Result<OpenSession>, status: number) {
  if (!result.ok) return sendResult(reply, result);
  const { token, user } = result.data;
  reply.setCookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_TTL_SECONDS });
  reply.log.info({ userId: user.id }, 'Sessão aberta');
  return sendData(reply, user, status);
}

export function registerAuthRoutes(app: FastifyInstance, service: AuthService) {
  app.post('/api/auth/signup', async (request, reply) => {
    const input = parseInput(signupSchema, request.body);
    if (!input.ok) return sendResult(reply, input);
    return sendSession(reply, await service.signup(input.data), 201);
  });

  app.post('/api/auth/login', async (request, reply) => {
    const input = parseInput(loginSchema, request.body);
    if (!input.ok) return sendResult(reply, input);
    const result = await service.login(input.data);
    if (!result.ok) request.log.warn('Tentativa de login recusada');
    return sendSession(reply, result, 200);
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token) await service.logout(token);
    reply.clearCookie(SESSION_COOKIE, cookieOptions);
    return sendData(reply, null);
  });

  app.get('/api/auth/me', async (request, reply) => {
    if (request.user) return sendData(reply, request.user);
    return sendResult(reply, {
      ok: false,
      kind: 'unauthorized',
      errors: [{ code: 'UNAUTHENTICATED', message: 'É preciso entrar para continuar.' }],
    });
  });

  app.get('/api/organizer/me', { preHandler: requireOrganizer }, async (request, reply) =>
    sendData(reply, currentUser(request)),
  );
}
