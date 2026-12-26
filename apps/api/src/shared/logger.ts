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
    // `log.error(erro)` usaria a mensagem original como `msg`.
    logMethod(args, method) {
      const [first, ...rest] = args as unknown[];
      if (!(first instanceof Error)) return method.apply(this, args);
      const { message } = sanitizeError(first);
      return method.apply(this, [{ err: first }, ...(rest.length > 0 ? rest : [message])] as unknown as typeof args);
    },
  },
};
