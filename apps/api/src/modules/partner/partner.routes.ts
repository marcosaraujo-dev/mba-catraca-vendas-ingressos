import type { FastifyInstance } from 'fastify';
import { requireApiKey } from './partner.auth.js';

declare module 'fastify' {
  interface FastifyInstance {
    partnerApiKey: string;
  }
}

export function registerPartnerRoutes(app: FastifyInstance) {
  app.addHook('onRequest', requireApiKey(app.partnerApiKey));

  const pending = () => Promise.reject(new Error('Rota ainda não implementada.'));
  app.get('/api/partner/events', pending);
  app.post('/api/partner/events/:eventId/purchases', pending);
  app.get('/api/partner/tickets/:ticketId', pending);
}
