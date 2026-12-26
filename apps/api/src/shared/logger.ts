import type { FastifyServerOptions } from 'fastify';

/** Opções do Pino usado pelo Fastify. Cabeçalhos sensíveis nunca são registrados. */
export const loggerOptions: FastifyServerOptions['logger'] = {
  level: process.env.LOG_LEVEL ?? 'info',
  redact: ['req.headers.authorization', 'req.headers.cookie', 'req.headers["x-api-key"]'],
};
