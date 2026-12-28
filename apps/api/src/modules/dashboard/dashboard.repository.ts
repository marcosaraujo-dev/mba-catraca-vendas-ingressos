import { eq, sql, type SQL } from 'drizzle-orm';
import type { Db, Tx } from '../../db/client.js';
import { tickets } from '../../db/schema.js';
import { findById } from '../events/events.repository.js';
import type { Event } from '../events/events.types.js';
import { countOccupiedSeats } from '../events/occupancy.repository.js';

/** Números do painel que saem só dos ingressos do evento. */
export interface TicketTotals {
  confirmed: number;
  pending: number;
  checkIns: number;
  revenueCents: number;
  refunded: number;
}

/** Leituras de um evento, todas do mesmo instante. */
export interface EventSnapshot {
  /** `null` quando o evento não existe. */
  event: Event | null;
  totalTickets: () => Promise<TicketTotals>;
  countOccupied: () => Promise<number>;
}

export interface DashboardRepository {
  /** Abre uma transação `repeatable read` somente leitura, sem travar o evento, e executa `work`. */
  withSnapshot<T>(eventId: string, work: (snapshot: EventSnapshot) => Promise<T>): Promise<T>;
}

const isConfirmed = sql`${tickets.status} = 'confirmed'`;

// `count` e `sum` são `bigint`: chegam como texto. A receita pode passar do limite de `integer`.
const countWhere = (condition: SQL) => sql`count(*) filter (where ${condition})`.mapWith(Number);

async function totalTickets(tx: Tx, eventId: string): Promise<TicketTotals> {
  const [row] = await tx
    .select({
      confirmed: countWhere(isConfirmed),
      pending: countWhere(sql`${tickets.status} = 'pending'`),
      // Estornado preserva a marca de check-in e não conta.
      checkIns: countWhere(sql`${isConfirmed} and ${tickets.checkedInAt} is not null`),
      revenueCents: sql`coalesce(sum(${tickets.priceCents}) filter (where ${isConfirmed}), 0)`.mapWith(Number),
      refunded: countWhere(sql`${tickets.status} = 'refunded'`),
    })
    .from(tickets)
    .where(eq(tickets.eventId, eventId));
  if (!row) throw new Error('A agregação dos ingressos não devolveu a linha.');
  return row;
}

async function snapshotOf(tx: Tx, eventId: string): Promise<EventSnapshot> {
  return {
    event: await findById(tx, eventId),
    totalTickets: () => totalTickets(tx, eventId),
    countOccupied: async () => (await countOccupiedSeats(tx, [eventId])).get(eventId) ?? 0,
  };
}

export function createDashboardRepository(db: Db): DashboardRepository {
  return {
    withSnapshot: (eventId, work) =>
      db.transaction(async (tx) => work(await snapshotOf(tx, eventId)), {
        isolationLevel: 'repeatable read',
        accessMode: 'read only',
      }),
  };
}
