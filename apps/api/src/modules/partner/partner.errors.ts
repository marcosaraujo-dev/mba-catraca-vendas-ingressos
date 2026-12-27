import type { FastifyReply, FastifyRequest } from 'fastify';
import { hasNul, InvalidCharacterError } from '../../shared/input-guard.js';
import { partnerPurchaseSchema } from './partner.schemas.js';

/** Códigos do contrato fixo e o status de cada um. */
const STATUS = {
  invalid_request: 422,
  event_not_available: 404,
  ticket_not_found: 404,
  sold_out: 409,
  internal_error: 500,
} as const;

export type PartnerError = keyof typeof STATUS;

export const sendPartnerError = (reply: FastifyReply, error: PartnerError) =>
  reply.code(STATUS[error]).send({ error });

/**
 * Byte NUL em parâmetro é um ID malformado (404); em corpo ou consulta, é requisição inválida.
 * A guarda confere o parâmetro primeiro, então o corpo da compra é revisto aqui: corpo
 * inválido vem antes do 404.
 */
function nulError(error: InvalidCharacterError, request: FastifyRequest): PartnerError {
  if (error.source !== 'params') return 'invalid_request';
  if (request.method !== 'POST') return 'ticket_not_found';
  const validBody = !hasNul(request.body) && partnerPurchaseSchema.safeParse(request.body).success;
  return validBody ? 'event_not_available' : 'invalid_request';
}

/** `setErrorHandler` do módulo: todo erro, inclusive os do Fastify, sai no formato do contrato. */
export function handlePartnerError(error: unknown, request: FastifyRequest, reply: FastifyReply) {
  if (error instanceof InvalidCharacterError) return sendPartnerError(reply, nulError(error, request));
  const { statusCode } = (error ?? {}) as { statusCode?: number };
  // JSON quebrado, `Content-Type` não aceito e corpo grande demais chegam aqui como 4xx.
  if (statusCode !== undefined && statusCode >= 400 && statusCode < 500) {
    return sendPartnerError(reply, 'invalid_request');
  }
  request.log.error({ err: error }, 'Erro não tratado na API de parceiros');
  return sendPartnerError(reply, 'internal_error');
}
