import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/client.js';
import { createAuthRepository } from './auth/auth.repository.js';
import { registerAuthRoutes } from './auth/auth.routes.js';
import { createAuthService, type AuthService } from './auth/auth.service.js';
import { registerHealthRoutes } from './health/health.routes.js';

export interface AppServices {
  db: Db;
  auth: AuthService;
}

export function createServices(db: Db): AppServices {
  return { db, auth: createAuthService(createAuthRepository(db)) };
}

export type AppModule = (app: FastifyInstance, services: AppServices) => void;

/**
 * Cada módulo é registrado em um escopo próprio do Fastify.
 * Para criar um módulo, acrescente-o a esta lista.
 */
export const modules: AppModule[] = [
  (app, { db }) => registerHealthRoutes(app, db),
  (app, { auth }) => registerAuthRoutes(app, auth),
];
