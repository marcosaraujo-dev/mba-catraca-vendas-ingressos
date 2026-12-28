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
    <dl className="stats">
      <div className="stat">
        <dt>Confirmados</dt>
        <dd>{confirmed}</dd>
      </div>
      <div className="stat">
        <dt>Pendentes</dt>
        <dd>{pending}</dd>
      </div>
      <div className="stat">
        <dt>Check-ins</dt>
        <dd>{checkIns}</dd>
      </div>
      <div className="stat">
        <dt>Vagas disponíveis</dt>
        <dd>{availableSeats}</dd>
      </div>
      <div className="stat">
        <dt>Receita</dt>
        <dd>{formatMoney(revenueCents)}</dd>
      </div>
      <div className="stat">
        <dt>Estornados</dt>
        <dd>{refunded}</dd>
      </div>
    </dl>
  );
}

/** Painel com os seis números de R12, na página de gestão. */
export function DashboardSection({ event }: SectionProps) {
  return (
    <section className="card" data-slot="dashboard">
      <h2>Painel</h2>
      {/* A chave recarrega os números quando o evento muda (edição, publicação ou cancelamento). */}
      <DashboardNumbers key={JSON.stringify(event)} eventId={event.id} />
    </section>
  );
}
