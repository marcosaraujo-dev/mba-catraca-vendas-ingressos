import { useState, type FormEvent } from 'react';
import type { ApiError } from '../../app/api';
import { ErrorList } from '../../app/ErrorList';
import { dateInputValue, parsePrice, priceInputValue, timeInputValue, toStartsAt } from './format';
import type { EventPayload, OrganizerEvent } from './types';

interface Props {
  initial?: OrganizerEvent;
  submitLabel: string;
  /** Devolve os erros da API; lista vazia significa sucesso. */
  onSubmit: (payload: EventPayload) => Promise<ApiError[]>;
}

const FIELDS = [
  { name: 'name', label: 'Nome', type: 'text', value: (event: OrganizerEvent) => event.name },
  { name: 'venue', label: 'Local', type: 'text', value: (event: OrganizerEvent) => event.venue },
  { name: 'date', label: 'Data', type: 'date', value: (event: OrganizerEvent) => dateInputValue(event.startsAt) },
  { name: 'time', label: 'Horário', type: 'time', value: (event: OrganizerEvent) => timeInputValue(event.startsAt) },
  { name: 'capacity', label: 'Lotação', type: 'text', value: (event: OrganizerEvent) => String(event.capacity) },
  { name: 'price', label: 'Preço (R$)', type: 'text', value: (event: OrganizerEvent) => priceInputValue(event.priceCents) },
];

function toPayload(form: HTMLFormElement): EventPayload {
  const data = new FormData(form);
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === 'string' ? value.trim() : '';
  };
  const capacity = text('capacity');
  return {
    name: text('name'),
    venue: text('venue'),
    startsAt: toStartsAt(text('date'), text('time')),
    capacity: capacity === '' ? null : Number(capacity),
    priceCents: parsePrice(text('price')),
  };
}

export function EventForm({ initial, submitLabel, onSubmit }: Props) {
  const [errors, setErrors] = useState<ApiError[]>([]);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    const failures = await onSubmit(toPayload(form));
    setBusy(false);
    setErrors(failures);
    // Criação: limpa para o próximo. Na recusa, o que foi digitado fica.
    if (failures.length === 0 && !initial) form.reset();
  }

  return (
    <>
      <ErrorList errors={errors} />
      {/* noValidate: as mensagens vêm da API, todas de uma vez. */}
      <form noValidate onSubmit={(event) => void submit(event)}>
        {FIELDS.map((field) => (
          <p key={field.name}>
            <label htmlFor={field.name}>{field.label}</label>{' '}
            <input id={field.name} name={field.name} type={field.type} defaultValue={initial && field.value(initial)} />
          </p>
        ))}
        <button type="submit" disabled={busy}>
          {submitLabel}
        </button>
      </form>
    </>
  );
}
