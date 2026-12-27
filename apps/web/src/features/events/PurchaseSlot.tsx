import type { ShowcaseEvent } from './types';

export interface PurchaseSlotProps {
  event: ShowcaseEvent;
  /** Recarrega a vitrine, para atualizar `availableSeats`. */
  reload: () => Promise<void>;
}

/** Espaço da compra em cada evento da vitrine (F03). */
export function PurchaseSlot({ event }: PurchaseSlotProps) {
  return <div data-slot="purchase" data-event-id={event.id} />;
}
