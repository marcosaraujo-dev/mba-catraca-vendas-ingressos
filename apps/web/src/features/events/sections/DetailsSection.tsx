import { useState } from 'react';
import { api, type ApiError } from '../../../app/api';
import { ErrorList } from '../../../app/ErrorList';
import { EventForm } from '../EventForm';
import { formatDateTime, formatMoney } from '../format';
import { STATUS_LABEL, type EventPayload, type OrganizerEvent } from '../types';
import type { SectionProps } from './section-props';

function Summary({ event }: { event: OrganizerEvent }) {
  return (
    <dl>
      <dt>Status</dt>
      <dd>{STATUS_LABEL[event.status]}</dd>
      <dt>Início</dt>
      <dd>{formatDateTime(event.startsAt)}</dd>
      <dt>Local</dt>
      <dd>{event.venue}</dd>
      <dt>Lotação</dt>
      <dd>{event.capacity}</dd>
      <dt>Preço</dt>
      <dd>{formatMoney(event.priceCents)}</dd>
    </dl>
  );
}

/** Ações de salvar e publicar, com a mensagem de sucesso e os erros da publicação. */
function useEventActions({ event, reload }: SectionProps) {
  const [notice, setNotice] = useState('');
  const [errors, setErrors] = useState<ApiError[]>([]);
  const url = `/api/organizer/events/${encodeURIComponent(event.id)}`;

  async function run(path: string, options: { method: string; body?: unknown }, message: string) {
    setNotice('');
    setErrors([]);
    const response = await api(path, options);
    if (response.ok) setNotice(message);
    // No 409 o evento mudou em outro lugar: recarregar mostra o estado atual.
    if (response.ok || response.status === 409) await reload();
    return response.ok ? [] : response.errors;
  }

  return {
    notice,
    errors,
    save: (body: EventPayload) => run(url, { method: 'PUT', body }, 'Alterações salvas.'),
    publish: async () => setErrors(await run(`${url}/publish`, { method: 'POST' }, 'Evento publicado.')),
  };
}

export function DetailsSection(props: SectionProps) {
  const { event } = props;
  const { notice, errors, save, publish } = useEventActions(props);

  return (
    <section>
      <Summary event={event} />
      {notice && <p role="status">{notice}</p>}
      <ErrorList errors={errors} />
      {event.status === 'draft' && (
        <button type="button" onClick={() => void publish()}>
          Publicar
        </button>
      )}
      {event.status !== 'cancelled' && (
        <>
          <h2>Editar</h2>
          {/* A chave recria o formulário com os valores que o servidor gravou. */}
          <EventForm key={JSON.stringify({ ...event, status: '' })} initial={event} submitLabel="Salvar" onSubmit={save} />
        </>
      )}
    </section>
  );
}
