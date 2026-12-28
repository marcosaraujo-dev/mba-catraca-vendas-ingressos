import type { BadgeTone } from '../../app/StatusBadge';

export type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';

/** Ingresso do próprio participante. */
export interface MyTicket {
  id: string;
  code: string;
  status: TicketStatus;
  priceCents: number;
  event: { id: string; name: string; venue: string; startsAt: string };
}

export const TICKET_STATUS_TONE: Record<TicketStatus, BadgeTone> = {
  pending: 'warning',
  confirmed: 'success',
  declined: 'danger',
  cancelled: 'neutral',
  refunded: 'info',
};

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  pending: 'pendente',
  confirmed: 'confirmado',
  declined: 'recusado',
  cancelled: 'cancelado',
  refunded: 'estornado',
};
