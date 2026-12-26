import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../../db/client.js';
import { sendData, sendErrors } from '../../shared/errors.js';

export function registerHealthRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/health', async (request, reply) => {
    try {
      await db.execute(sql`select 1`);
    } catch (error) {
      request.log.error({ err: error }, 'Banco indisponível');
      return sendErrors(reply, 503, [{ code: 'DATABASE_UNAVAILABLE', message: 'Banco de dados indisponível.' }]);
    }
    return sendData(reply, { status: 'ok' });
  });
}
