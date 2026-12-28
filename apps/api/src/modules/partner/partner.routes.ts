import type { FastifyInstance } from 'fastify';
import { requireApiKey } from './partner.auth.js';
import { handlePartnerError, sendPartnerError } from './partner.errors.js';
import { partnerPurchaseSchema } from './partner.schemas.js';
import type { PartnerService } from './partner.service.js';

declare module 'fastify' {
  interface FastifyInstance {
    partnerApiKey: string;
  }
}

type ByEvent = { Params: { eventId: string } };
type ByTicket = { Params: { ticketId: string } };

/** API de parceiros: JSON do contrato fixo, sem o envelope da API interna. */
export function registerPartnerRoutes(app: FastifyInstance, service: PartnerService) {
  app.addHook('onRequest', requireApiKey(app.partnerApiKey));
  app.setErrorHandler(handlePartnerError);

  app.get('/api/partner/events', () => service.listEvents());

  app.post<ByEvent>('/api/partner/events/:eventId/purchases', async (request, reply) => {
    const input = partnerPurchaseSchema.safeParse(request.body);
    if (!input.success) return sendPartnerError(reply, 'invalid_request');
    const { eventId } = request.params;
    const result = await service.purchase(eventId, input.data);
    if (!result.ok) {
      return sendPartnerError(reply, result.kind === 'conflict' ? 'sold_out' : 'event_not_available');
    }
    request.log.info({ eventId, ticketId: result.data.ticketId }, 'Compra de parceiro registrada');
    return reply.code(202).send(result.data);
  });

  app.get<ByTicket>('/api/partner/tickets/:ticketId', async (request, reply) => {
    const result = await service.getTicket(request.params.ticketId);
    return result.ok ? reply.send(result.data) : sendPartnerError(reply, 'ticket_not_found');
  });
}
