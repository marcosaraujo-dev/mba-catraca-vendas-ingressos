import type { ApiError } from './api';

/** Todos os erros devolvidos pela API, de uma vez. */
export function ErrorList({ errors }: { errors: ApiError[] }) {
  if (errors.length === 0) return null;
  return (
    <ul role="alert">
      {errors.map((error) => (
        <li key={`${error.field ?? ''}-${error.message}`}>{error.message}</li>
      ))}
    </ul>
  );
}
