export type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';

/** Entidade de domínio. As respostas da API são tipos à parte. */
export interface Ticket {
  id: string;
  code: string;
  eventId: string;
  /** `null` na compra sem conta (API de parceiros). */
  buyerUserId: string | null;
  buyerEmail: string;
  priceCents: number;
  status: TicketStatus;
  /** `checkedIn` é derivado: há check-in quando não é `null`. */
  checkedInAt: Date | null;
  createdAt: Date;
}
