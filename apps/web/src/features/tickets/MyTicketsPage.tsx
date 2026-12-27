import { ErrorList } from '../../app/ErrorList';
import { useLoad } from '../../app/useLoad';
import { formatDateTime, formatMoney } from '../events/format';
import { TICKET_STATUS_LABEL, type MyTicket } from './types';

function TicketList({ tickets }: { tickets: MyTicket[] }) {
  if (tickets.length === 0) return <p>Você ainda não comprou ingressos.</p>;
  return (
    <ul>
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <h2>{ticket.event.name}</h2>
          <dl>
            <dt>Data e hora</dt>
            <dd>{formatDateTime(ticket.event.startsAt)}</dd>
            <dt>Local</dt>
            <dd>{ticket.event.venue}</dd>
            <dt>Valor pago</dt>
            <dd>{formatMoney(ticket.priceCents)}</dd>
            <dt>Status</dt>
            <dd>{TICKET_STATUS_LABEL[ticket.status]}</dd>
            <dt>Código</dt>
            <dd>{ticket.code}</dd>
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
      {!result && <p>Carregando...</p>}
      {result && (result.ok ? <TicketList tickets={result.data} /> : <ErrorList errors={result.errors} />)}
    </>
  );
}
