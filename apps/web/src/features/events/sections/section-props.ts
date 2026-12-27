import type { OrganizerEvent } from '../types';

/** O que toda seção da página de gestão recebe. O evento já passou pela guarda de posse. */
export interface SectionProps {
  event: OrganizerEvent;
  /** Recarrega o evento depois de uma ação que o altera. */
  reload: () => Promise<void>;
}
