import { and, asc, desc, eq, isNull, lte } from 'drizzle-orm';
import type { Db, Tx } from '../../db/client.js';
import { events, gatewayJobs, tickets } from '../../db/schema.js';
import { lockEvent } from '../events/events.repository.js';
import type { Event } from '../events/events.types.js';
import { countOccupiedSeats } from '../events/occupancy.repository.js';
import type { Ticket, TicketStatus } from './tickets.types.js';

export interface GatewayJob {
  ticketId: string;
  eventId: string;
  approve: boolean;
}

export interface NewGatewayJob {
  ticketId: string;
  approve: boolean;
  dueAt: Date;
}

/** Ingresso com os dados do evento, para "Meus ingressos". */
export interface OwnedTicket {
  ticket: Ticket;
  event: Pick<Event, 'id' | 'name' | 'venue' | 'startsAt'>;
}

/** Operações de compra disponíveis enquanto a linha do evento está travada. */
export interface LockedSale {
  /** `null` quando o evento não existe. */
  event: Event | null;
  countOccupied(): Promise<number>;
  /** `false` quando o código já existe; a transação continua utilizável. */
  insertTicket(ticket: Ticket): Promise<boolean>;
  insertJob(job: NewGatewayJob): Promise<void>;
}

export interface TicketsRepository {
  /** Abre a transação, trava o evento e executa `work`. */
  withLockedEvent<T>(eventId: string, work: (sale: LockedSale) => Promise<T>): Promise<T>;
  /** Mais recentes primeiro. */
  listByBuyer(userId: string): Promise<OwnedTicket[]>;
  listDueJobs(now: Date): Promise<GatewayJob[]>;
  /** Aplica a resposta do gateway e marca o job; só altera ingresso ainda `pending`. */
  settleJob(job: GatewayJob, now: Date): Promise<void>;
}

export async function findById(executor: Db | Tx, id: string): Promise<Ticket | null> {
  const [row] = await executor.select().from(tickets).where(eq(tickets.id, id));
  return row ?? null;
}

export async function findByCode(executor: Db | Tx, code: string): Promise<Ticket | null> {
  const [row] = await executor.select().from(tickets).where(eq(tickets.code, code));
  return row ?? null;
}

function lockedSale(tx: Tx, eventId: string, event: Event | null): LockedSale {
  return {
    event,
    async countOccupied() {
      return (await countOccupiedSeats(tx, [eventId])).get(eventId) ?? 0;
    },
    async insertTicket(ticket) {
      const rows = await tx
        .insert(tickets)
        .values(ticket)
        .onConflictDoNothing({ target: tickets.code })
        .returning({ id: tickets.id });
      return rows.length > 0;
    },
    async insertJob(job) {
      await tx.insert(gatewayJobs).values(job);
    },
  };
}

function listByBuyer(db: Db, userId: string): Promise<OwnedTicket[]> {
  const event = { id: events.id, name: events.name, venue: events.venue, startsAt: events.startsAt };
  return db
    .select({ ticket: tickets, event })
    .from(tickets)
    .innerJoin(events, eq(events.id, tickets.eventId))
    .where(eq(tickets.buyerUserId, userId))
    .orderBy(desc(tickets.createdAt), desc(tickets.id));
}

/** Leitura sem lock: a decisão é tomada de novo dentro da transação de cada job. */
function listDueJobs(db: Db, now: Date): Promise<GatewayJob[]> {
  return db
    .select({ ticketId: gatewayJobs.ticketId, eventId: tickets.eventId, approve: gatewayJobs.approve })
    .from(gatewayJobs)
    .innerJoin(tickets, eq(tickets.id, gatewayJobs.ticketId))
    .where(and(isNull(gatewayJobs.processedAt), lte(gatewayJobs.dueAt, now)))
    .orderBy(asc(gatewayJobs.dueAt));
}

// O evento é travado antes do ingresso, na mesma ordem das demais mutações.
async function settle(tx: Tx, { ticketId, eventId, approve }: GatewayJob, now: Date) {
  await lockEvent(tx, eventId);
  const status: TicketStatus = approve ? 'confirmed' : 'declined';
  await tx
    .update(tickets)
    .set({ status })
    .where(and(eq(tickets.id, ticketId), eq(tickets.status, 'pending')));
  await tx.update(gatewayJobs).set({ processedAt: now }).where(eq(gatewayJobs.ticketId, ticketId));
}

export function createTicketsRepository(db: Db): TicketsRepository {
  const readCommitted = { isolationLevel: 'read committed' } as const;
  return {
    withLockedEvent: (eventId, work) =>
      db.transaction(async (tx) => work(lockedSale(tx, eventId, await lockEvent(tx, eventId))), readCommitted),
    listByBuyer: (userId) => listByBuyer(db, userId),
    listDueJobs: (now) => listDueJobs(db, now),
    settleJob: (job, now) => db.transaction((tx) => settle(tx, job, now), readCommitted),
  };
}
