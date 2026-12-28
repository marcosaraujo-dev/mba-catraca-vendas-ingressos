import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { api, type ApiError } from '../../app/api';
import { ErrorList } from '../../app/ErrorList';
import { useSession, type User } from '../../app/session-context';

export interface Field {
  name: string;
  label: string;
  type: 'text' | 'email' | 'password';
  autoComplete: string;
}

interface Props {
  title: string;
  submitLabel: string;
  endpoint: string;
  fields: Field[];
}

function useAuthSubmit(endpoint: string) {
  const { signIn } = useSession();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [errors, setErrors] = useState<ApiError[]>([]);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const body = Object.fromEntries(new FormData(event.currentTarget));
    const result = await api<User>(endpoint, { method: 'POST', body });
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    signIn(result.data);
    await navigate(from ?? (result.data.role === 'organizer' ? '/organizador/eventos' : '/'));
  }

  return { errors, busy, submit };
}

export function AuthForm({ title, submitLabel, endpoint, fields }: Props) {
  const { errors, busy, submit } = useAuthSubmit(endpoint);

  return (
    <section className="card card--narrow">
      <h1>{title}</h1>
      <ErrorList errors={errors} />
      {/* noValidate: as mensagens vêm da API, todas de uma vez. */}
      <form className="form" noValidate onSubmit={(event) => void submit(event)}>
        {fields.map((field) => (
          <div key={field.name} className="field">
            <label htmlFor={field.name}>{field.label}</label>
            <input className="input" id={field.name} name={field.name} type={field.type} autoComplete={field.autoComplete} />
          </div>
        ))}
        <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy}>
          {submitLabel}
        </button>
      </form>
    </section>
  );
}
