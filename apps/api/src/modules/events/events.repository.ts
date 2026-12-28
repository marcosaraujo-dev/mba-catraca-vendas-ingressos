import { asc, eq } from 'drizzle-orm';
import type { Db, Tx } from '../../db/client.js';
import { events } from '../../db/schema.js';
import type { Event, EventStatus } from './events.types.js';
import { countOccupiedSeats } from './occupancy.repository.js';

type EventRow = typeof events.$inferSelect;
export type EventChanges = Partial<Omit<Event, 'id' | 'organizerId'>>;

/** Operações disponíveis enquanto a linha do evento está travada. */
export interface LockedEvent {
  /** `null` quando o evento não existe. */
  event: Event | null;
  countOccupied(): Promise<number>;
  save(changes: EventChanges): Promise<Event>;
}

export interface EventsRepository {
  insert(event: Event): Promise<Event>;
  findById(id: string): Promise<Event | null>;
  listByOrganizer(organizerId: string): Promise<Event[]>;
  listOnSale(): Promise<Event[]>;
  countOccupied(ids: string[]): Promise<Map<string, number>>;
  /** Abre a transação, trava o evento e executa `work`. */
  withLockedEvent<T>(id: string, work: (locked: LockedEvent) => Promise<T>): Promise<T>;
}

/** Condição SQL de "evento à venda"; equivale a `isOnSale`. */
export const onSaleCondition = eq(events.status, 'published' satisfies EventStatus);

function toEvent(row: EventRow): Event {
  const { id, organizerId, name, venue, startsAt, capacity, priceCents, status } = row;
  return { id, organizerId, name, venue, startsAt, capacity, priceCents, status };
}

/**
 * `SELECT ... FOR UPDATE` na linha do evento. Toda mutação de evento ou de ingresso chama
 * isto primeiro, dentro da transação, antes de tocar nos ingressos.
 */
export async function lockEvent(tx: Tx, eventId: string): Promise<Event | null> {
  const [row] = await tx.select().from(events).where(eq(events.id, eventId)).for('update');
  return row ? toEvent(row) : null;
}

/** Leitura sem lock: para decidir venda ou alteração, use `lockEvent`. */
export async function findById(executor: Db | Tx, eventId: string): Promise<Event | null> {
  const [row] = await executor.select().from(events).where(eq(events.id, eventId));
  return row ? toEvent(row) : null;
}

function lockedEvent(tx: Tx, id: string, event: Event | null): LockedEvent {
  return {
    event,
    async countOccupied() {
      return (await countOccupiedSeats(tx, [id])).get(id) ?? 0;
    },
    async save(changes) {
      const [row] = await tx
        .update(events)
        .set({ ...changes, updatedAt: new Date() })
        .where(eq(events.id, id))
        .returning();
      if (!row) throw new Error('Evento travado não foi encontrado na atualização.');
      return toEvent(row);
    },
  };
}

export function createEventsRepository(db: Db): EventsRepository {
  return {
    async insert(event) {
      const [row] = await db.insert(events).values(event).returning();
      if (!row) throw new Error('A inserção do evento não devolveu a linha.');
      return toEvent(row);
    },
    findById: (id) => findById(db, id),
    async listByOrganizer(organizerId) {
      const rows = await db
        .select()
        .from(events)
        .where(eq(events.organizerId, organizerId))
        .orderBy(asc(events.startsAt), asc(events.id));
      return rows.map(toEvent);
    },
    async listOnSale() {
      const rows = await db.select().from(events).where(onSaleCondition).orderBy(asc(events.startsAt), asc(events.id));
      return rows.map(toEvent);
    },
    countOccupied: (ids) => countOccupiedSeats(db, ids),
    withLockedEvent: (id, work) =>
      db.transaction(async (tx) => work(lockedEvent(tx, id, await lockEvent(tx, id))), {
        isolationLevel: 'read committed',
      }),
  };
}
