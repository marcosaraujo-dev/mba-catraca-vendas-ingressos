import { NOT_FOUND_ERROR } from '../../shared/errors.js';
import { newId } from '../../shared/ids.js';
import { fail, ok, type Result } from '../../shared/result.js';
import { toSaoPauloIso } from '../../shared/time.js';
import { availableSeats, isOnSale, type Event } from '../events/events.types.js';
import { gatewayOutcome, type GatewayOutcome } from './card.js';
import { newTicketCode } from './ticket-code.js';
import type { LockedSale, OwnedTicket, TicketsRepository } from './tickets.repository.js';
import type { Ticket, TicketStatus } from './tickets.types.js';

const CODE_ATTEMPTS = 5;

export interface Buyer {
  /** `null` na compra sem conta (API de parceiros). */
  userId: string | null;
  email: string;
}

export interface PurchaseInput {
  eventId: string;
  buyer: Buyer;
  /** Já validado por `cardNumberSchema`. */
  cardNumber: string;
}

export interface PurchaseDto {
  ticketId: string;
  code: string;
  status: TicketStatus;
}

export interface MyTicketDto {
  id: string;
  code: string;
  status: TicketStatus;
  priceCents: number;
  event: { id: string; name: string; venue: string; startsAt: string };
}

export interface TicketsService {
  /** Serviço de compra único: `not_found` fora de venda, `conflict` sem vaga. */
  purchase(input: PurchaseInput): Promise<Result<PurchaseDto>>;
  listOwn(userId: string): Promise<MyTicketDto[]>;
}

type NewTicket = Omit<Ticket, 'code'>;

async function insertWithUniqueCode(sale: LockedSale, ticket: NewTicket, newCode: () => string): Promise<string> {
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
    const code = newCode();
    if (await sale.insertTicket({ ...ticket, code })) return code;
  }
  throw new Error('Não foi possível sortear um código de ingresso livre.');
}

function pendingTicket(event: Event, buyer: Buyer, createdAt: Date): NewTicket {
  return {
    id: newId('tkt'),
    eventId: event.id,
    buyerUserId: buyer.userId,
    buyerEmail: buyer.email.toLowerCase(),
    priceCents: event.priceCents,
    status: 'pending',
    checkedInAt: null,
    createdAt,
  };
}

async function sell(
  sale: LockedSale,
  buyer: Buyer,
  outcome: GatewayOutcome,
  newCode: () => string,
): Promise<Result<PurchaseDto>> {
  const { event } = sale;
  if (!event || !isOnSale(event)) return fail('not_found', [NOT_FOUND_ERROR]);
  if (availableSeats(event, await sale.countOccupied()) === 0) {
    return fail('conflict', [{ code: 'SOLD_OUT', message: 'Ingressos esgotados' }]);
  }
  // Relógio da aplicação, lido depois do lock: `now()` do banco é o início da transação.
  const now = new Date();
  const ticket = pendingTicket(event, buyer, now);
  const code = await insertWithUniqueCode(sale, ticket, newCode);
  const dueAt = new Date(now.getTime() + outcome.delayMs);
  await sale.insertJob({ ticketId: ticket.id, approve: outcome.approve, dueAt });
  return ok({ ticketId: ticket.id, code, status: ticket.status });
}

function toMyTicketDto({ ticket, event }: OwnedTicket): MyTicketDto {
  const { id, code, status, priceCents } = ticket;
  return { id, code, status, priceCents, event: { ...event, startsAt: toSaoPauloIso(event.startsAt) } };
}

export function createTicketsService(repository: TicketsRepository, newCode = newTicketCode): TicketsService {
  return {
    purchase({ eventId, buyer, cardNumber }) {
      // O número do cartão termina aqui: só o resultado decidido segue adiante.
      const outcome = gatewayOutcome(cardNumber);
      return repository.withLockedEvent(eventId, (sale) => sell(sale, buyer, outcome, newCode));
    },

    async listOwn(userId) {
      return (await repository.listByBuyer(userId)).map(toMyTicketDto);
    },
  };
}
