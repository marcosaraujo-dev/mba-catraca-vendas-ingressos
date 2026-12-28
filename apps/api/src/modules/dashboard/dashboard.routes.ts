import type { FastifyInstance } from 'fastify';
import { sendResult } from '../../shared/errors.js';
import { currentUser, requireOrganizer } from '../../shared/guards.js';
import type { DashboardService } from './dashboard.service.js';

type ById = { Params: { id: string } };

export function registerDashboardRoutes(app: FastifyInstance, service: DashboardService) {
  app.get<ById>('/api/organizer/events/:id/dashboard', { preHandler: requireOrganizer }, async (request, reply) =>
    sendResult(reply, await service.getOwn(currentUser(request).id, request.params.id)),
  );
}
