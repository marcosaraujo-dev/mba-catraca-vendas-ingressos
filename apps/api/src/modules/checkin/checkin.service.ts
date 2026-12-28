import { NOT_FOUND_ERROR } from '../../shared/errors.js';
import { fail, ok, type Result } from '../../shared/result.js';
import type { Event } from '../events/events.types.js';
import type { Ticket } from '../tickets/tickets.types.js';
import type { CheckInRepository, LockedDoor } from './checkin.repository.js';
import type { CheckInInput } from './checkin.schemas.js';

const MESSAGES = {
  invalid_for_event: 'Ingresso inválido para este evento',
  event_cancelled: 'Evento cancelado',
  not_confirmed: 'Ingresso não confirmado',
  already_used: 'Ingresso já utilizado',
  granted: 'Entrada liberada',
} as const;

export type CheckInOutcome = keyof typeof MESSAGES;

export interface CheckInDto {
  outcome: CheckInOutcome;
  message: string;
}

export interface CheckInService {
  /** Recebe a validação já feita para só devolvê-la depois de conferir a posse. */
  checkIn(organizerId: string, eventId: string, input: Result<CheckInInput>): Promise<Result<CheckInDto>>;
}

// Sem a flag `u`, o `i` não casa caracteres de fora do ASCII que virariam letras em maiúsculas.
const CODE_FORMAT = /^[A-Z0-9]{8}$/i;

async function findInEvent(door: LockedDoor, eventId: string, code: string): Promise<Ticket | null> {
  if (!CODE_FORMAT.test(code)) return null;
  const ticket = await door.findTicket(code.toUpperCase());
  return ticket?.eventId === eventId ? ticket : null;
}

/** A ordem das condições é parte da regra: vale a primeira que se aplicar. */
function decide(event: Event, ticket: Ticket): CheckInOutcome {
  if (event.status === 'cancelled') return 'event_cancelled';
  if (ticket.status !== 'confirmed') return 'not_confirmed';
  return ticket.checkedInAt === null ? 'granted' : 'already_used';
}

async function read(door: LockedDoor, event: Event, code: string): Promise<CheckInOutcome> {
  const ticket = await findInEvent(door, event.id, code);
  if (!ticket) return 'invalid_for_event';
  const outcome = decide(event, ticket);
  // Relógio lido depois do lock: leituras simultâneas do mesmo evento passam uma de cada vez.
  if (outcome === 'granted') await door.markCheckedIn(ticket.id, new Date());
  return outcome;
}

export function createCheckInService(repository: CheckInRepository): CheckInService {
  return {
    checkIn(organizerId, eventId, input) {
      return repository.withLockedEvent(eventId, async (door) => {
        if (door.event?.organizerId !== organizerId) return fail('not_found', [NOT_FOUND_ERROR]);
        if (!input.ok) return input;
        const outcome = await read(door, door.event, input.data.code);
        return ok({ outcome, message: MESSAGES[outcome] });
      });
    },
  };
}
