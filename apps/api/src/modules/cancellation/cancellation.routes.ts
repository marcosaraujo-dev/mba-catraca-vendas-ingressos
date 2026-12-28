import type { FastifyInstance } from 'fastify';
import { sendResult } from '../../shared/errors.js';
import { currentUser, requireOrganizer } from '../../shared/guards.js';
import type { CancellationService } from './cancellation.service.js';

type ById = { Params: { id: string } };

export function registerCancellationRoutes(app: FastifyInstance, service: CancellationService) {
  app.post<ById>('/api/organizer/events/:id/cancel', { preHandler: requireOrganizer }, async (request, reply) => {
    const userId = currentUser(request).id;
    const result = await service.cancel(userId, request.params.id);
    if (result.ok) {
      const { id: eventId, refunded, cancelled } = result.data;
      request.log.info({ userId, eventId, refunded, cancelled }, 'Evento cancelado');
    }
    return sendResult(reply, result);
  });
}
