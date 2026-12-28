import { NOT_FOUND_ERROR } from '../../shared/errors.js';
import { fail, ok, type Result } from '../../shared/result.js';
import type { EventStatus } from '../events/events.types.js';
import type { CancellationRepository, CancelledTickets } from './cancellation.repository.js';

export interface CancellationDto extends CancelledTickets {
  id: string;
  status: EventStatus;
}

export interface CancellationService {
  /** Cancelamento irreversível de um evento publicado, mesmo com o início já passado. */
  cancel(organizerId: string, eventId: string): Promise<Result<CancellationDto>>;
}

const conflict = (code: string, message: string) => fail('conflict', [{ code, message }]);

export function createCancellationService(repository: CancellationRepository): CancellationService {
  return {
    cancel(organizerId, eventId) {
      return repository.withLockedEvent(eventId, async ({ event, cancelEvent }) => {
        if (event?.organizerId !== organizerId) return fail('not_found', [NOT_FOUND_ERROR]);
        if (event.status === 'draft') {
          return conflict('EVENT_NOT_PUBLISHED', 'Só um evento publicado pode ser cancelado.');
        }
        if (event.status === 'cancelled') {
          return conflict('EVENT_ALREADY_CANCELLED', 'Este evento já foi cancelado.');
        }
        const changed = await cancelEvent();
        return ok({ id: event.id, status: 'cancelled', ...changed });
      });
    },
  };
}
