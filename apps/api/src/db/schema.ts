import { sql } from 'drizzle-orm';
import { boolean, index, integer, pgEnum, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', ['participant', 'organizer']);

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // Sempre gravado em minúsculas.
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRole('role').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)],
);

export const eventStatus = pgEnum('event_status', ['draft', 'published', 'cancelled']);

export const events = pgTable(
  'events',
  {
    id: text('id').primaryKey(),
    organizerId: text('organizer_id')
      .notNull()
      .references(() => users.id),
    name: text('name').notNull(),
    venue: text('venue').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    capacity: integer('capacity').notNull(),
    priceCents: integer('price_cents').notNull(),
    status: eventStatus('status').notNull().default('draft'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('events_organizer_id_idx').on(table.organizerId),
    index('events_status_starts_at_idx').on(table.status, table.startsAt),
  ],
);

// Os cinco status e `checked_in_at` já nascem aqui: check-in e cancelamento não alteram o modelo.
export const ticketStatus = pgEnum('ticket_status', ['pending', 'confirmed', 'declined', 'cancelled', 'refunded']);

export const tickets = pgTable(
  'tickets',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id),
    // Nulo na compra feita por parceiro, que não tem conta.
    buyerUserId: text('buyer_user_id').references(() => users.id),
    // Sempre gravado em minúsculas.
    buyerEmail: text('buyer_email').notNull(),
    // Preço do evento no momento da compra.
    priceCents: integer('price_cents').notNull(),
    status: ticketStatus('status').notNull().default('pending'),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('tickets_event_id_status_idx').on(table.eventId, table.status),
    index('tickets_buyer_user_id_idx').on(table.buyerUserId),
  ],
);

/** Fila do gateway simulado. Guarda só o resultado já decidido, nunca o cartão. */
export const gatewayJobs = pgTable(
  'gateway_jobs',
  {
    ticketId: text('ticket_id')
      .primaryKey()
      .references(() => tickets.id),
    approve: boolean('approve').notNull(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [index('gateway_jobs_pending_due_at_idx').on(table.dueAt).where(sql`${table.processedAt} is null`)],
);
