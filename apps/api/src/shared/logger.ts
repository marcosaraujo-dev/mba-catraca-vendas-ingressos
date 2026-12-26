import type { FastifyServerOptions } from 'fastify';
import { sanitizeError } from './safe-error.js';

/**
 * Opções do Pino usado pelo Fastify. Cabeçalhos sensíveis nunca são registrados, e todo erro
 * passa por `sanitizeError`, em qualquer módulo.
 */
type LoggerOptions = Exclude<FastifyServerOptions['logger'], boolean | undefined>;

export const loggerOptions: LoggerOptions = {
  level: process.env.LOG_LEVEL ?? 'info',
  redact: ['req.headers.authorization', 'req.headers.cookie', 'req.headers["x-api-key"]'],
  serializers: { err: sanitizeError, error: sanitizeError },
  hooks: {
    // Sem texto, o Pino copia para `msg` a mensagem original do erro, antes do serializer.
    logMethod(args, method) {
      const [first, msg, ...rest] = args as unknown[];
      const error = first instanceof Error ? first : (first as { err?: unknown } | null)?.err;
      if (!(error instanceof Error) || msg !== undefined) return method.apply(this, args);
      const context = first instanceof Error ? { err: first } : first;
      return method.apply(this, [context, sanitizeError(error).message, ...rest] as unknown as typeof args);
    },
  },
};
