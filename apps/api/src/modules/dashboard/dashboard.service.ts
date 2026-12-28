import { NOT_FOUND_ERROR } from '../../shared/errors.js';
import { fail, ok, type Result } from '../../shared/result.js';
import { availableSeats } from '../events/events.types.js';
import type { DashboardRepository, TicketTotals } from './dashboard.repository.js';

/** Os seis números de R12. */
export interface DashboardDto {
  confirmed: number;
  pending: number;
  checkIns: number;
  availableSeats: number;
  revenueCents: number;
  refunded: number;
}

export interface DashboardService {
  /** Painel do próprio evento, em qualquer status. */
  getOwn(organizerId: string, eventId: string): Promise<Result<DashboardDto>>;
}

function toDto(totals: TicketTotals, seats: number): DashboardDto {
  const { confirmed, pending, checkIns, revenueCents, refunded } = totals;
  return { confirmed, pending, checkIns, availableSeats: seats, revenueCents, refunded };
}

export function createDashboardService(repository: DashboardRepository): DashboardService {
  return {
    getOwn(organizerId, eventId) {
      return repository.withSnapshot(eventId, async ({ event, totalTickets, countOccupied }) => {
        if (event?.organizerId !== organizerId) return fail('not_found', [NOT_FOUND_ERROR]);
        const totals = await totalTickets();
        return ok(toDto(totals, availableSeats(event, await countOccupied())));
      });
    },
  };
}
