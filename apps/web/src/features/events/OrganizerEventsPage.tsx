import { Link } from 'react-router';
import { api } from '../../app/api';
import { ErrorList } from '../../app/ErrorList';
import { StatusBadge } from '../../app/StatusBadge';
import { useLoad } from '../../app/useLoad';
import { EventForm } from './EventForm';
import { formatDateTime, formatMoney } from './format';
import { STATUS_LABEL, STATUS_TONE, type EventPayload, type OrganizerEvent } from './types';

const ENDPOINT = '/api/organizer/events';

function EventList({ events }: { events: OrganizerEvent[] }) {
  if (events.length === 0) return <p className="card state">Você ainda não tem eventos.</p>;
  return (
    <ul role="list" className="card-grid">
      {events.map((event) => (
        <li key={event.id} className="card">
          <Link to={`/organizador/eventos/${event.id}`}>{event.name}</Link>
          <div>
            <StatusBadge tone={STATUS_TONE[event.status]} label={STATUS_LABEL[event.status]} />
          </div>
          <p>{formatDateTime(event.startsAt)}</p>
          <p className="price">{formatMoney(event.priceCents)}</p>
        </li>
      ))}
    </ul>
  );
}

export function OrganizerEventsPage() {
  const { result, reload } = useLoad<OrganizerEvent[]>(ENDPOINT);

  async function create(payload: EventPayload) {
    const response = await api(ENDPOINT, { method: 'POST', body: payload });
    if (!response.ok) return response.errors;
    await reload();
    return [];
  }

  return (
    <>
      <h1>Meus eventos</h1>
      {!result && <p className="card state">Carregando...</p>}
      {result && (result.ok ? <EventList events={result.data} /> : <ErrorList errors={result.errors} />)}
      <section className="card">
        <h2>Novo evento</h2>
        <EventForm submitLabel="Criar evento" onSubmit={create} />
      </section>
    </>
  );
}
