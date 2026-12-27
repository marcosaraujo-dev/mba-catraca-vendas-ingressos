import type { FastifyReply, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { InvalidCharacterError } from './input-guard.js';
import type { AppError, ErrorKind, Result } from './result.js';

const STATUS_BY_KIND: Record<ErrorKind, number> = {
  validation: 422,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
};

const timestamp = () => new Date().toISOString();

/** Mesmo corpo para rota inexistente e recurso inexistente ou alheio. */
export const NOT_FOUND_ERROR: AppError = { code: 'NOT_FOUND', message: 'Recurso não encontrado.' };

export function sendData<T>(reply: FastifyReply, data: T, status = 200) {
  return reply.code(status).send({ success: true, data, timestamp: timestamp() });
}

export function sendErrors(reply: FastifyReply, status: number, errors: AppError[]) {
  return reply.code(status).send({ success: false, errors, timestamp: timestamp() });
}

export function sendResult<T>(reply: FastifyReply, result: Result<T>, status = 200) {
  return result.ok
    ? sendData(reply, result.data, status)
    : sendErrors(reply, STATUS_BY_KIND[result.kind], result.errors);
}

/** Valida a entrada com Zod, acumulando todos os erros. */
export function parseInput<T>(schema: z.ZodType<T>, input: unknown): Result<T> {
  const isObject = typeof input === 'object' && input !== null && !Array.isArray(input);
  const parsed = schema.safeParse(isObject ? input : {});
  if (parsed.success) return { ok: true, data: parsed.data };
  const errors = parsed.error.issues.map((issue) => ({
    field: issue.path.join('.'),
    code: 'VALIDATION_ERROR',
    message: issue.message,
  }));
  return { ok: false, kind: 'validation', errors };
}

/** Handler de erros da API interna: nunca devolve stack trace nem a mensagem original. */
export function handleError(error: unknown, request: FastifyRequest, reply: FastifyReply) {
  const { statusCode, code } = (error ?? {}) as { statusCode?: number; code?: string };
  if (code === 'FST_ERR_CTP_INVALID_JSON_BODY' || error instanceof SyntaxError) {
    return sendErrors(reply, 422, [{ code: 'INVALID_BODY', message: 'Corpo da requisição não é um JSON válido.' }]);
  }
  if (error instanceof InvalidCharacterError) {
    return sendErrors(reply, 422, [{ field: error.field, code: error.code, message: error.message }]);
  }
  if (statusCode !== undefined && statusCode >= 400 && statusCode < 500) {
    return sendErrors(reply, statusCode, [{ code: 'BAD_REQUEST', message: 'Requisição inválida.' }]);
  }
  const errorId = randomUUID();
  request.log.error({ err: error, errorId }, 'Erro não tratado');
  return sendErrors(reply, 500, [
    { code: 'INTERNAL_ERROR', message: `Ocorreu um erro inesperado. Informe o código ${errorId} ao suporte.` },
  ]);
}
