import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { api, type ApiError } from '../../app/api';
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
    <>
      <h1>{title}</h1>
      {errors.length > 0 && (
        <ul role="alert">
          {errors.map((error) => (
            <li key={`${error.field ?? ''}-${error.message}`}>{error.message}</li>
          ))}
        </ul>
      )}
      {/* noValidate: as mensagens vêm da API, todas de uma vez. */}
      <form noValidate onSubmit={(event) => void submit(event)}>
        {fields.map((field) => (
          <p key={field.name}>
            <label htmlFor={field.name}>{field.label}</label>{' '}
            <input id={field.name} name={field.name} type={field.type} autoComplete={field.autoComplete} />
          </p>
        ))}
        <button type="submit" disabled={busy}>
          {submitLabel}
        </button>
      </form>
    </>
  );
}
