import type { BadgeTone } from '../../app/StatusBadge';

export type EventStatus = 'draft' | 'published' | 'cancelled';

/** Evento na área do organizador. */
export interface OrganizerEvent {
  id: string;
  name: string;
  venue: string;
  /** ISO 8601 com deslocamento `-03:00`. */
  startsAt: string;
  capacity: number;
  priceCents: number;
  status: EventStatus;
}

/** Evento à venda, como a vitrine o recebe. */
export interface ShowcaseEvent {
  id: string;
  name: string;
  venue: string;
  startsAt: string;
  priceCents: number;
  availableSeats: number;
}

/** Corpo de criação e edição. `null` marca o que não foi possível interpretar: a API recusa. */
export interface EventPayload {
  name: string;
  venue: string;
  startsAt: string;
  capacity: number | null;
  priceCents: number | null;
}

export const STATUS_TONE: Record<EventStatus, BadgeTone> = {
  draft: 'neutral',
  published: 'success',
  cancelled: 'danger',
};

export const STATUS_LABEL: Record<EventStatus, string> = {
  draft: 'Rascunho',
  published: 'Publicado',
  cancelled: 'Cancelado',
};
