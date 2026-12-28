import { useState } from 'react';
import { api, type ApiError } from '../../../app/api';
import { ErrorList } from '../../../app/ErrorList';
import { StatusBadge } from '../../../app/StatusBadge';
import { EventForm } from '../EventForm';
import { formatDateTime, formatMoney } from '../format';
import { STATUS_LABEL, STATUS_TONE, type EventPayload, type OrganizerEvent } from '../types';
import type { SectionProps } from './section-props';

function Summary({ event }: { event: OrganizerEvent }) {
  return (
    <dl className="dl">
      <div>
        <dt>Status</dt>
        <dd>
          <StatusBadge tone={STATUS_TONE[event.status]} label={STATUS_LABEL[event.status]} />
        </dd>
      </div>
      <div>
        <dt>Início</dt>
        <dd>{formatDateTime(event.startsAt)}</dd>
      </div>
      <div>
        <dt>Local</dt>
        <dd>{event.venue}</dd>
      </div>
      <div>
        <dt>Lotação</dt>
        <dd>{event.capacity}</dd>
      </div>
      <div>
        <dt>Preço</dt>
        <dd>{formatMoney(event.priceCents)}</dd>
      </div>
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
    else if (response.status !== 409) return response.errors;
    // No 409 o evento mudou em outro lugar: a mensagem fica na seção, porque o formulário
    // pode sumir ao recarregar o estado atual.
    else setErrors(response.errors);
    await reload();
    return [];
  }

  async function publish() {
    const failures = await run(`${url}/publish`, { method: 'POST' }, 'Evento publicado.');
    if (failures.length > 0) setErrors(failures);
  }

  return {
    notice,
    errors,
    save: (body: EventPayload) => run(url, { method: 'PUT', body }, 'Alterações salvas.'),
    publish,
  };
}

export function DetailsSection(props: SectionProps) {
  const { event } = props;
  const { notice, errors, save, publish } = useEventActions(props);

  return (
    <section className="stack">
      <div className="card">
        <Summary event={event} />
        {/* Em evento cancelado não sobra sucesso anterior; os erros continuam visíveis. */}
        {notice && event.status !== 'cancelled' && (
          <p role="status" className="alert alert--success">
            {notice}
          </p>
        )}
        <ErrorList errors={errors} />
        {event.status === 'draft' && (
          <div className="form__actions">
            <button type="button" className="btn btn--primary" onClick={() => void publish()}>
              Publicar
            </button>
          </div>
        )}
      </div>
      {event.status !== 'cancelled' && (
        <div className="card">
          <h2>Editar</h2>
          {/* A chave recria o formulário com os valores que o servidor gravou. */}
          <EventForm key={JSON.stringify({ ...event, status: '' })} initial={event} submitLabel="Salvar" onSubmit={save} />
        </div>
      )}
    </section>
  );
}
