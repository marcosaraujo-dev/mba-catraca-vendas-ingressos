import type { FastifyReply, FastifyRequest } from 'fastify';
import { handleError, sendResult } from '../../shared/errors.js';
import { currentUser, requireOrganizer } from '../../shared/guards.js';
import { hasNul } from '../../shared/input-guard.js';
import type { EventsService } from './events.service.js';

/** Recusa da própria requisição (corpo ilegível ou inválido), e não falha inesperada. */
function isClientError(error: unknown): boolean {
  const { statusCode } = (error ?? {}) as { statusCode?: number };
  return statusCode !== undefined && statusCode >= 400 && statusCode < 500;
}

/**
 * Opções das rotas que recebem corpo para um evento. Sessão e papel são conferidos antes da
 * leitura do corpo; quando o corpo é recusado, a posse é conferida antes de responder, para o
 * 404 vir antes do erro de corpo. No caminho normal quem confere a posse é o serviço, com o
 * evento travado, sem consulta a mais.
 */
export function ownEventOnly(events: EventsService) {
  async function errorHandler(error: unknown, request: FastifyRequest, reply: FastifyReply) {
    const { id } = request.params as { id: string };
    // ID com byte NUL não pode ir ao banco: segue para o 422.
    if (isClientError(error) && !hasNul(id)) {
      const owned = await events.getOwn(currentUser(request).id, id);
      if (!owned.ok) return sendResult(reply, owned);
    }
    return handleError(error, request, reply);
  }
  return { onRequest: requireOrganizer, errorHandler };
}
