import type { FastifyInstance } from 'fastify';
import { parseInput, sendResult } from '../../shared/errors.js';
import { currentUser } from '../../shared/guards.js';
import { checkInSchema } from './checkin.schemas.js';
import { ownEventOnly } from '../events/events.guards.js';
import type { EventsService } from '../events/events.service.js';
import type { CheckInService } from './checkin.service.js';

type ById = { Params: { id: string } };

export function registerCheckInRoutes(app: FastifyInstance, service: CheckInService, events: EventsService) {
  app.post<ById>('/api/organizer/events/:id/checkins', ownEventOnly(events), async (request, reply) => {
    const userId = currentUser(request).id;
    const eventId = request.params.id;
    const result = await service.checkIn(userId, eventId, parseInput(checkInSchema, request.body));
    // O código não vai para o log: ele dá acesso ao evento.
    if (result.ok) request.log.info({ userId, eventId, outcome: result.data.outcome }, 'Leitura de check-in');
    return sendResult(reply, result);
  });
}
