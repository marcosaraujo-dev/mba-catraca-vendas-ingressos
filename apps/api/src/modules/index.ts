import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/client.js';
import { createAuthRepository } from './auth/auth.repository.js';
import { registerAuthRoutes } from './auth/auth.routes.js';
import { createAuthService, type AuthService } from './auth/auth.service.js';
import { createCancellationRepository } from './cancellation/cancellation.repository.js';
import { registerCancellationRoutes } from './cancellation/cancellation.routes.js';
import { createCancellationService, type CancellationService } from './cancellation/cancellation.service.js';
import { createCheckInRepository } from './checkin/checkin.repository.js';
import { registerCheckInRoutes } from './checkin/checkin.routes.js';
import { createCheckInService, type CheckInService } from './checkin/checkin.service.js';
import { createDashboardRepository } from './dashboard/dashboard.repository.js';
import { registerDashboardRoutes } from './dashboard/dashboard.routes.js';
import { createDashboardService, type DashboardService } from './dashboard/dashboard.service.js';
import { createEventsRepository } from './events/events.repository.js';
import { registerEventRoutes } from './events/events.routes.js';
import { createEventsService, type EventsService } from './events/events.service.js';
import { registerHealthRoutes } from './health/health.routes.js';
import { createPartnerRepository } from './partner/partner.repository.js';
import { registerPartnerRoutes } from './partner/partner.routes.js';
import { createPartnerService } from './partner/partner.service.js';
import { createTicketsRepository } from './tickets/tickets.repository.js';
import { registerTicketRoutes } from './tickets/tickets.routes.js';
import { createTicketsService, type TicketsService } from './tickets/tickets.service.js';

export interface AppServices {
  db: Db;
  auth: AuthService;
  events: EventsService;
  tickets: TicketsService;
  checkin: CheckInService;
  cancellation: CancellationService;
  dashboard: DashboardService;
}

export function createServices(db: Db): AppServices {
  return {
    db,
    auth: createAuthService(createAuthRepository(db)),
    events: createEventsService(createEventsRepository(db)),
    tickets: createTicketsService(createTicketsRepository(db)),
    checkin: createCheckInService(createCheckInRepository(db)),
    cancellation: createCancellationService(createCancellationRepository(db)),
    dashboard: createDashboardService(createDashboardRepository(db)),
  };
}

export type AppModule = (app: FastifyInstance, services: AppServices) => void;

/**
 * Cada módulo é registrado em um escopo próprio do Fastify.
 * Para criar um módulo, acrescente-o a esta lista.
 */
export const modules: AppModule[] = [
  (app, { db }) => registerHealthRoutes(app, db),
  (app, { auth }) => registerAuthRoutes(app, auth),
  (app, { events }) => registerEventRoutes(app, events),
  (app, { tickets }) => registerTicketRoutes(app, tickets),
  (app, { db, events, tickets }) =>
    registerPartnerRoutes(app, createPartnerService(createPartnerRepository(db), events, tickets)),
  (app, { checkin, events }) => registerCheckInRoutes(app, checkin, events),
  (app, { cancellation, events }) => registerCancellationRoutes(app, cancellation, events),
  (app, { dashboard }) => registerDashboardRoutes(app, dashboard),
];
