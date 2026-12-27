import type { FastifyReply, FastifyRequest } from 'fastify';
import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * `onRequest` que exige o `X-Api-Key`, antes de o corpo ser lido. Os hashes têm sempre o mesmo
 * tamanho, então a comparação leva o mesmo tempo para qualquer chave recebida.
 */
export function requireApiKey(apiKey: string) {
  const expected = digest(apiKey);
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const received = request.headers['x-api-key'];
    if (typeof received === 'string' && timingSafeEqual(digest(received), expected)) return undefined;
    return reply.code(401).send({ error: 'unauthorized' });
  };
}
