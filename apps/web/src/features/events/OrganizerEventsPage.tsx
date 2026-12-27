import { Link } from 'react-router';
import { api } from '../../app/api';
import { ErrorList } from '../../app/ErrorList';
import { useLoad } from '../../app/useLoad';
import { EventForm } from './EventForm';
import { formatDateTime, formatMoney } from './format';
import { STATUS_LABEL, type EventPayload, type OrganizerEvent } from './types';

const ENDPOINT = '/api/organizer/events';

function EventList({ events }: { events: OrganizerEvent[] }) {
  if (events.length === 0) return <p>Você ainda não tem eventos.</p>;
  return (
    <ul>
      {events.map((event) => (
        <li key={event.id}>
          <Link to={`/organizador/eventos/${event.id}`}>{event.name}</Link>
          {` — ${STATUS_LABEL[event.status]} — ${formatDateTime(event.startsAt)} — ${formatMoney(event.priceCents)}`}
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
      {!result && <p>Carregando...</p>}
      {result && (result.ok ? <EventList events={result.data} /> : <ErrorList errors={result.errors} />)}
      <h2>Novo evento</h2>
      <EventForm submitLabel="Criar evento" onSubmit={create} />
    </>
  );
}
