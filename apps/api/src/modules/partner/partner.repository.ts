import type { Db } from '../../db/client.js';
import { findById } from '../tickets/tickets.repository.js';
import type { Ticket } from '../tickets/tickets.types.js';

export interface PartnerRepository {
  /** Ingresso de qualquer canal de venda; `null` quando não existe. */
  findTicket(ticketId: string): Promise<Ticket | null>;
}

export function createPartnerRepository(db: Db): PartnerRepository {
  return { findTicket: (ticketId) => findById(db, ticketId) };
}
