import type { FastifyReply, FastifyRequest } from 'fastify';
import { sendErrors } from './errors.js';
import type { Role, SessionUser } from './session-user.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: SessionUser | null;
  }
}

/** Guarda de `onRequest` que exige sessão (401) com o papel informado (403). */
function requireRole(role: Role) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) {
      return sendErrors(reply, 401, [{ code: 'UNAUTHENTICATED', message: 'É preciso entrar para continuar.' }]);
    }
    if (request.user.role !== role) {
      return sendErrors(reply, 403, [{ code: 'FORBIDDEN', message: 'Acesso negado.' }]);
    }
    return undefined;
  };
}

export const requireParticipant = requireRole('participant');
export const requireOrganizer = requireRole('organizer');

/** Usuário da request em rotas protegidas por uma das guardas. */
export function currentUser(request: FastifyRequest): SessionUser {
  if (!request.user) throw new Error('Rota sem guarda de sessão.');
  return request.user;
}
