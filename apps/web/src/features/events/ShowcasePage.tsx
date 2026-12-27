import { ErrorList } from '../../app/ErrorList';
import { useLoad } from '../../app/useLoad';
import { formatDateTime, formatMoney } from './format';
import { PurchaseSlot } from './PurchaseSlot';
import type { ShowcaseEvent } from './types';

function Showcase({ events, reload }: { events: ShowcaseEvent[]; reload: () => Promise<void> }) {
  if (events.length === 0) return <p>Nenhum evento à venda no momento.</p>;
  return (
    <ul>
      {events.map((event) => (
        <li key={event.id}>
          <h2>{event.name}</h2>
          <p>{formatDateTime(event.startsAt)}</p>
          <p>{event.venue}</p>
          <p>{formatMoney(event.priceCents)}</p>
          <PurchaseSlot event={event} reload={reload} />
        </li>
      ))}
    </ul>
  );
}

export function ShowcasePage() {
  const { result, reload } = useLoad<ShowcaseEvent[]>('/api/events');

  return (
    <>
      <h1>Eventos</h1>
      {!result && <p>Carregando...</p>}
      {result && (result.ok ? <Showcase events={result.data} reload={reload} /> : <ErrorList errors={result.errors} />)}
    </>
  );
}
