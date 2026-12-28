import { and, eq } from 'drizzle-orm';
import type { Db, Tx } from '../../db/client.js';
import { events, tickets } from '../../db/schema.js';
import { lockEvent } from '../events/events.repository.js';
import type { Event, EventStatus } from '../events/events.types.js';
import type { TicketStatus } from '../tickets/tickets.types.js';

/** Quantidade de ingressos alterados pelo cancelamento. */
export interface CancelledTickets {
  refunded: number;
  cancelled: number;
}

/** Operações de cancelamento disponíveis enquanto a linha do evento está travada. */
export interface LockedCancellation {
  /** `null` quando o evento não existe. */
  event: Event | null;
  /** Cancela o evento, estorna os ingressos confirmados e cancela os pendentes. */
  cancelEvent: () => Promise<CancelledTickets>;
}

export interface CancellationRepository {
  /** Abre a transação, trava o evento e executa `work`. */
  withLockedEvent<T>(eventId: string, work: (locked: LockedCancellation) => Promise<T>): Promise<T>;
}

async function moveTickets(tx: Tx, eventId: string, from: TicketStatus, to: TicketStatus): Promise<number> {
  const rows = await tx
    .update(tickets)
    .set({ status: to })
    .where(and(eq(tickets.eventId, eventId), eq(tickets.status, from)))
    .returning({ id: tickets.id });
  return rows.length;
}

// `checked_in_at` e a fila do gateway ficam como estão: a resposta tardia só altera `pending`.
async function cancel(tx: Tx, eventId: string): Promise<CancelledTickets> {
  const status: EventStatus = 'cancelled';
  await tx.update(events).set({ status, updatedAt: new Date() }).where(eq(events.id, eventId));
  const refunded = await moveTickets(tx, eventId, 'confirmed', 'refunded');
  const cancelled = await moveTickets(tx, eventId, 'pending', 'cancelled');
  return { refunded, cancelled };
}

export function createCancellationRepository(db: Db): CancellationRepository {
  return {
    withLockedEvent: (eventId, work) =>
      db.transaction(
        async (tx) => work({ event: await lockEvent(tx, eventId), cancelEvent: () => cancel(tx, eventId) }),
        { isolationLevel: 'read committed' },
      ),
  };
}
