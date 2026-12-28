import { ErrorList } from '../../../app/ErrorList';
import { useLoad } from '../../../app/useLoad';
import { formatMoney } from '../format';
import type { SectionProps } from './section-props';

interface Dashboard {
  confirmed: number;
  pending: number;
  checkIns: number;
  availableSeats: number;
  revenueCents: number;
  refunded: number;
}

function DashboardNumbers({ eventId }: { eventId: string }) {
  const { result } = useLoad<Dashboard>(`/api/organizer/events/${encodeURIComponent(eventId)}/dashboard`);

  if (!result) return <p>Carregando...</p>;
  if (!result.ok) return <ErrorList errors={result.errors} />;
  const { confirmed, pending, checkIns, availableSeats, revenueCents, refunded } = result.data;
  return (
    <dl>
      <dt>Confirmados</dt>
      <dd>{confirmed}</dd>
      <dt>Pendentes</dt>
      <dd>{pending}</dd>
      <dt>Check-ins</dt>
      <dd>{checkIns}</dd>
      <dt>Vagas disponíveis</dt>
      <dd>{availableSeats}</dd>
      <dt>Receita</dt>
      <dd>{formatMoney(revenueCents)}</dd>
      <dt>Estornados</dt>
      <dd>{refunded}</dd>
    </dl>
  );
}

/** Painel com os seis números de R12, na página de gestão. */
export function DashboardSection({ event }: SectionProps) {
  return (
    <section data-slot="dashboard">
      <h2>Painel</h2>
      {/* A chave recarrega os números quando o evento muda (edição, publicação ou cancelamento). */}
      <DashboardNumbers key={JSON.stringify(event)} eventId={event.id} />
    </section>
  );
}
