import { useState } from 'react';
import { ErrorList } from '../../app/ErrorList';
import { useLoad } from '../../app/useLoad';
import { formatDateTime, formatMoney } from './format';
import { PurchaseSlot } from './PurchaseSlot';
import type { ShowcaseEvent } from './types';

interface ShowcaseProps {
  events: ShowcaseEvent[];
  reload: () => Promise<void>;
  onNotice: (message: string) => void;
}

function Showcase({ events, reload, onNotice }: ShowcaseProps) {
  if (events.length === 0) return <p className="card state">Nenhum evento à venda no momento.</p>;
  return (
    <ul role="list" className="card-grid">
      {events.map((event) => (
        <li key={event.id} className="card">
          <h2 id={`titulo-${event.id}`}>{event.name}</h2>
          <p>{formatDateTime(event.startsAt)}</p>
          <p>{event.venue}</p>
          <p className="price">{formatMoney(event.priceCents)}</p>
          <PurchaseSlot event={event} reload={reload} onNotice={onNotice} />
        </li>
      ))}
    </ul>
  );
}

export function ShowcasePage() {
  const { result, reload } = useLoad<ShowcaseEvent[]>('/api/events');
  const [notice, setNotice] = useState('');

  return (
    <>
      <h1>Eventos</h1>
      {notice && <p role="alert" className="alert alert--warning">{notice}</p>}
      {!result && <p className="card state">Carregando...</p>}
      {result && (result.ok ? <Showcase events={result.data} reload={reload} onNotice={setNotice} /> : <ErrorList errors={result.errors} />)}
    </>
  );
}
