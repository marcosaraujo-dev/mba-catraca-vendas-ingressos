export type EventStatus = 'draft' | 'published' | 'cancelled';

/** Entidade de domínio. O modelo de persistência e as respostas da API são tipos à parte. */
export interface Event {
  id: string;
  organizerId: string;
  name: string;
  venue: string;
  startsAt: Date;
  capacity: number;
  priceCents: number;
  status: EventStatus;
}

/**
 * Regra de venda (R02): publicado e não cancelado, mesmo com a data já passada.
 * O filtro equivalente em SQL é `onSaleCondition`, no repositório.
 */
export const isOnSale = (event: Pick<Event, 'status'>): boolean => event.status === 'published';

/** Vagas disponíveis (R05): nunca negativas, e zero em evento cancelado. */
export const availableSeats = (event: Pick<Event, 'status' | 'capacity'>, occupied: number): number =>
  event.status === 'cancelled' ? 0 : Math.max(0, event.capacity - occupied);
