import { useId, useRef, useState, type FormEvent } from 'react';
import { api, type ApiError } from '../../../app/api';
import { ErrorList } from '../../../app/ErrorList';
import type { SectionProps } from './section-props';

interface CheckInReading {
  outcome: string;
  message: string;
}

function useCheckIn(eventId: string) {
  const [code, setCode] = useState('');
  const [reading, setReading] = useState<CheckInReading | null>(null);
  const [errors, setErrors] = useState<ApiError[]>([]);
  const [busy, setBusy] = useState(false);
  // Vale antes da próxima renderização, quando o botão ainda não está desabilitado.
  const sending = useRef(false);

  async function submit(form: FormEvent) {
    form.preventDefault();
    // Campo vazio não é leitura: um segundo clique logo após a resposta apagaria a mensagem.
    if (sending.current || code.trim() === '') return;
    sending.current = true;
    setBusy(true);
    setReading(null);
    setErrors([]);
    const url = `/api/organizer/events/${encodeURIComponent(eventId)}/checkins`;
    const response = await api<CheckInReading>(url, { method: 'POST', body: { code } });
    if (response.ok) {
      setReading(response.data);
      setCode('');
    } else {
      setErrors(response.errors);
    }
    sending.current = false;
    setBusy(false);
  }

  return { code, setCode, reading, errors, busy, submit };
}

function CheckInForm({ eventId }: { eventId: string }) {
  const id = useId();
  const { code, setCode, reading, errors, busy, submit } = useCheckIn(eventId);
  return (
    <>
      <h2>Check-in</h2>
      <ErrorList errors={errors} />
      <form className="form form--inline" noValidate onSubmit={(form) => void submit(form)}>
        <div className="field">
          <label htmlFor={id}>Código do ingresso</label>
          <input
          className="input code"
          id={id}
          type="text"
          autoComplete="off"
          // Somente leitura, e não desabilitado, para o foco continuar no campo.
          readOnly={busy}
          value={code}
          onChange={(change) => setCode(change.target.value)}
        />
        </div>
        <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy}>
          Validar
        </button>
      </form>
      {reading && (
        <p role="status" className="alert alert--success checkin-result" data-outcome={reading.outcome}>
          {reading.message}
        </p>
      )}
    </>
  );
}

/** Check-in por código, na página de gestão de evento publicado ou cancelado. */
export function CheckInSection({ event }: SectionProps) {
  // A chave descarta o resultado de leituras anteriores quando o status muda.
  return (
    <section className="card" data-slot="checkin">
      {event.status !== 'draft' && <CheckInForm key={event.status} eventId={event.id} />}
    </section>
  );
}
