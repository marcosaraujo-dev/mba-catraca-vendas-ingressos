import { NOT_FOUND_ERROR } from '../../shared/errors.js';
import { fail, ok, type Result } from '../../shared/result.js';
import type { EventsService, OnSaleEventDto } from '../events/events.service.js';
import type { PurchaseDto, TicketsService } from '../tickets/tickets.service.js';
import type { TicketStatus } from '../tickets/tickets.types.js';
import type { PartnerRepository } from './partner.repository.js';
import type { PartnerPurchaseInput } from './partner.schemas.js';

/** Formatos do contrato fixo do brief: exatamente estes campos. */
export type PartnerEventDto = Omit<OnSaleEventDto, 'venue'>;

export interface PartnerTicketDto {
  ticketId: string;
  code: string;
  eventId: string;
  status: TicketStatus;
  checkedIn: boolean;
}

export interface PartnerService {
  listEvents(): Promise<PartnerEventDto[]>;
  /** Compra sem conta; `not_found` fora de venda, `conflict` sem vaga. */
  purchase(eventId: string, input: PartnerPurchaseInput): Promise<Result<PurchaseDto>>;
  getTicket(ticketId: string): Promise<Result<PartnerTicketDto>>;
}

export function createPartnerService(
  repository: PartnerRepository,
  events: EventsService,
  tickets: TicketsService,
): PartnerService {
  return {
    async listEvents() {
      // Campo a campo: o que a vitrine ganhar não vaza para o contrato.
      return (await events.listOnSale()).map(({ id, name, startsAt, priceCents, availableSeats }) => ({
        id,
        name,
        startsAt,
        priceCents,
        availableSeats,
      }));
    },

    purchase(eventId, { buyerEmail, cardNumber }) {
      return tickets.purchase({ eventId, buyer: { userId: null, email: buyerEmail }, cardNumber });
    },

    async getTicket(ticketId) {
      const ticket = await repository.findTicket(ticketId);
      if (!ticket) return fail('not_found', [NOT_FOUND_ERROR]);
      const { id, code, eventId, status, checkedInAt } = ticket;
      return ok({ ticketId: id, code, eventId, status, checkedIn: checkedInAt !== null });
    },
  };
}
