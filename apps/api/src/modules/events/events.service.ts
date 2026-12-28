import { NOT_FOUND_ERROR } from '../../shared/errors.js';
import { newId } from '../../shared/ids.js';
import { fail, ok, type Result } from '../../shared/result.js';
import { toSaoPauloIso } from '../../shared/time.js';
import type { EventsRepository, LockedEvent } from './events.repository.js';
import type { EventInput } from './events.schemas.js';
import { availableSeats, type Event, type EventStatus } from './events.types.js';

/** Evento na visão do dono. */
export interface EventDto {
  id: string;
  name: string;
  venue: string;
  startsAt: string;
  capacity: number;
  priceCents: number;
  status: EventStatus;
}

/** Evento à venda, como a vitrine e a API de parceiros o veem. */
export interface OnSaleEventDto {
  id: string;
  name: string;
  venue: string;
  startsAt: string;
  priceCents: number;
  availableSeats: number;
}

export interface EventsService {
  listOnSale(): Promise<OnSaleEventDto[]>;
  listOwn(organizerId: string): Promise<EventDto[]>;
  /** Guarda de posse: evento inexistente ou alheio responde o mesmo `not_found`. */
  getOwn(organizerId: string, eventId: string): Promise<Result<EventDto>>;
  create(organizerId: string, input: EventInput): Promise<Result<EventDto>>;
  /** Recebe a validação já feita para só devolvê-la depois de conferir posse e estado. */
  update(organizerId: string, eventId: string, input: Result<EventInput>): Promise<Result<EventDto>>;
  publish(organizerId: string, eventId: string): Promise<Result<EventDto>>;
}

function toDto({ id, name, venue, startsAt, capacity, priceCents, status }: Event): EventDto {
  return { id, name, venue, startsAt: toSaoPauloIso(startsAt), capacity, priceCents, status };
}

function toOnSaleDto(event: Event, occupied: number): OnSaleEventDto {
  const { id, name, venue, startsAt, priceCents } = event;
  const seats = availableSeats(event, occupied);
  return { id, name, venue, startsAt: toSaoPauloIso(startsAt), priceCents, availableSeats: seats };
}

const notFound = () => fail('not_found', [NOT_FOUND_ERROR]);
const conflict = (code: string, message: string) => fail('conflict', [{ code, message }]);

async function applyUpdate(locked: LockedEvent, input: Result<EventInput>): Promise<Result<EventDto>> {
  if (!input.ok) return input;
  const occupied = await locked.countOccupied();
  if (input.data.capacity < occupied) {
    const message = `A lotação não pode ser menor que as vagas ocupadas (${occupied}).`;
    return fail('validation', [{ field: 'capacity', code: 'CAPACITY_BELOW_OCCUPIED', message }]);
  }
  return ok(toDto(await locked.save(input.data)));
}

async function applyPublish(locked: LockedEvent, event: Event): Promise<Result<EventDto>> {
  if (event.status === 'cancelled') {
    return conflict('EVENT_CANCELLED', 'Este evento foi cancelado e não pode ser publicado.');
  }
  if (event.status !== 'draft') return conflict('EVENT_NOT_DRAFT', 'Só um rascunho pode ser publicado.');
  if (event.startsAt.getTime() <= Date.now()) {
    return conflict('EVENT_IN_THE_PAST', 'Só um evento com início no futuro pode ser publicado.');
  }
  return ok(toDto(await locked.save({ status: 'published' })));
}

export function createEventsService(repository: EventsRepository): EventsService {
  return {
    async listOnSale() {
      const list = await repository.listOnSale();
      const occupied = await repository.countOccupied(list.map((event) => event.id));
      return list.map((event) => toOnSaleDto(event, occupied.get(event.id) ?? 0));
    },

    async listOwn(organizerId) {
      return (await repository.listByOrganizer(organizerId)).map(toDto);
    },

    async getOwn(organizerId, eventId) {
      const event = await repository.findById(eventId);
      return event?.organizerId === organizerId ? ok(toDto(event)) : notFound();
    },

    async create(organizerId, input) {
      const event = await repository.insert({ ...input, id: newId('evt'), organizerId, status: 'draft' });
      return ok(toDto(event));
    },

    update(organizerId, eventId, input) {
      return repository.withLockedEvent(eventId, async (locked) => {
        if (locked.event?.organizerId !== organizerId) return notFound();
        if (locked.event.status === 'cancelled') {
          return conflict('EVENT_CANCELLED', 'Evento cancelado não pode ser alterado.');
        }
        return applyUpdate(locked, input);
      });
    },

    publish(organizerId, eventId) {
      return repository.withLockedEvent(eventId, async (locked) => {
        if (locked.event?.organizerId !== organizerId) return notFound();
        return applyPublish(locked, locked.event);
      });
    },
  };
}
