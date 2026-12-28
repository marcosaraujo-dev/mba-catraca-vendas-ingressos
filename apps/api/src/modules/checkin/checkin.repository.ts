import { eq } from 'drizzle-orm';
import type { Db, Tx } from '../../db/client.js';
import { tickets } from '../../db/schema.js';
import { lockEvent } from '../events/events.repository.js';
import type { Event } from '../events/events.types.js';
import { findByCode } from '../tickets/tickets.repository.js';
import type { Ticket } from '../tickets/tickets.types.js';

/** Operações de check-in disponíveis enquanto a linha do evento está travada. */
export interface LockedDoor {
  /** `null` quando o evento não existe. */
  event: Event | null;
  findTicket(code: string): Promise<Ticket | null>;
  markCheckedIn(ticketId: string, at: Date): Promise<void>;
}

export interface CheckInRepository {
  /** Abre a transação, trava o evento e executa `work`. */
  withLockedEvent<T>(eventId: string, work: (door: LockedDoor) => Promise<T>): Promise<T>;
}

function lockedDoor(tx: Tx, event: Event | null): LockedDoor {
  return {
    event,
    findTicket: (code) => findByCode(tx, code),
    async markCheckedIn(ticketId, at) {
      await tx.update(tickets).set({ checkedInAt: at }).where(eq(tickets.id, ticketId));
    },
  };
}

export function createCheckInRepository(db: Db): CheckInRepository {
  return {
    withLockedEvent: (eventId, work) =>
      db.transaction(async (tx) => work(lockedDoor(tx, await lockEvent(tx, eventId))), {
        isolationLevel: 'read committed',
      }),
  };
}
