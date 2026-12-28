import { ErrorList } from '../../app/ErrorList';
import { StatusBadge } from '../../app/StatusBadge';
import { useLoad } from '../../app/useLoad';
import { formatDateTime, formatMoney } from '../events/format';
import { TICKET_STATUS_LABEL, TICKET_STATUS_TONE, type MyTicket } from './types';

function TicketList({ tickets }: { tickets: MyTicket[] }) {
  if (tickets.length === 0) return <p className="card state">Você ainda não comprou ingressos.</p>;
  return (
    <ul role="list" className="card-grid">
      {tickets.map((ticket) => (
        <li key={ticket.id} className="card">
          <h2>{ticket.event.name}</h2>
          <dl className="dl">
            <div>
              <dt>Data e hora</dt>
              <dd>{formatDateTime(ticket.event.startsAt)}</dd>
            </div>
            <div>
              <dt>Local</dt>
              <dd>{ticket.event.venue}</dd>
            </div>
            <div>
              <dt>Valor pago</dt>
              <dd>{formatMoney(ticket.priceCents)}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <StatusBadge tone={TICKET_STATUS_TONE[ticket.status]} label={TICKET_STATUS_LABEL[ticket.status]} />
              </dd>
            </div>
            <div>
              <dt>Código</dt>
              <dd className="code">{ticket.code}</dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  );
}

export function MyTicketsPage() {
  const { result } = useLoad<MyTicket[]>('/api/my/tickets');

  return (
    <>
      <h1>Meus ingressos</h1>
      {!result && <p className="card state">Carregando...</p>}
      {result && (result.ok ? <TicketList tickets={result.data} /> : <ErrorList errors={result.errors} />)}
    </>
  );
}
