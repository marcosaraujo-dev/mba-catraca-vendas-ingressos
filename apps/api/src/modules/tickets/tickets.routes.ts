import type { FastifyInstance } from 'fastify';
import { parseInput, sendData, sendResult } from '../../shared/errors.js';
import { currentUser, requireParticipant } from '../../shared/guards.js';
import { purchaseSchema } from './card.js';
import type { TicketsService } from './tickets.service.js';

type ById = { Params: { id: string } };

const participantOnly = { preHandler: requireParticipant };

export function registerTicketRoutes(app: FastifyInstance, service: TicketsService) {
  app.post<ById>('/api/events/:id/purchases', participantOnly, async (request, reply) => {
    const input = parseInput(purchaseSchema, request.body);
    if (!input.ok) return sendResult(reply, input);
    const { id: userId, email } = currentUser(request);
    const eventId = request.params.id;
    const result = await service.purchase({ eventId, buyer: { userId, email }, cardNumber: input.data.cardNumber });
    if (result.ok) request.log.info({ userId, eventId, ticketId: result.data.ticketId }, 'Compra registrada');
    return sendResult(reply, result, 201);
  });

  app.get('/api/my/tickets', participantOnly, async (request, reply) =>
    sendData(reply, await service.listOwn(currentUser(request).id)),
  );
}
