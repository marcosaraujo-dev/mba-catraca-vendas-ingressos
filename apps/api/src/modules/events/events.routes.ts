import type { FastifyInstance } from 'fastify';
import { parseInput, sendData, sendResult } from '../../shared/errors.js';
import { currentUser, requireOrganizer } from '../../shared/guards.js';
import { ownEventOnly } from './events.guards.js';
import { eventSchema } from './events.schemas.js';
import type { EventsService } from './events.service.js';

type ById = { Params: { id: string } };

const BASE = '/api/organizer/events';
const organizerOnly = { onRequest: requireOrganizer };

function registerOrganizerRoutes(app: FastifyInstance, service: EventsService) {
  app.get(BASE, organizerOnly, async (request, reply) =>
    sendData(reply, await service.listOwn(currentUser(request).id)),
  );

  app.post(BASE, organizerOnly, async (request, reply) => {
    const input = parseInput(eventSchema, request.body);
    if (!input.ok) return sendResult(reply, input);
    const userId = currentUser(request).id;
    const result = await service.create(userId, input.data);
    if (result.ok) request.log.info({ userId, eventId: result.data.id }, 'Evento criado');
    return sendResult(reply, result, 201);
  });

  app.get<ById>(`${BASE}/:id`, organizerOnly, async (request, reply) =>
    sendResult(reply, await service.getOwn(currentUser(request).id, request.params.id)),
  );

  app.put<ById>(`${BASE}/:id`, ownEventOnly(service), async (request, reply) => {
    const userId = currentUser(request).id;
    const result = await service.update(userId, request.params.id, parseInput(eventSchema, request.body));
    if (result.ok) request.log.info({ userId, eventId: result.data.id }, 'Evento alterado');
    return sendResult(reply, result);
  });

  app.post<ById>(`${BASE}/:id/publish`, ownEventOnly(service), async (request, reply) => {
    const userId = currentUser(request).id;
    const result = await service.publish(userId, request.params.id);
    if (result.ok) request.log.info({ userId, eventId: result.data.id }, 'Evento publicado');
    return sendResult(reply, result);
  });
}

export function registerEventRoutes(app: FastifyInstance, service: EventsService) {
  app.get('/api/events', async (_request, reply) => sendData(reply, await service.listOnSale()));
  registerOrganizerRoutes(app, service);
}
