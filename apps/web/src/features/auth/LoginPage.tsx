import { AuthForm, type Field } from './AuthForm';

const FIELDS: Field[] = [
  { name: 'email', label: 'E-mail', type: 'email', autoComplete: 'email' },
  { name: 'password', label: 'Senha', type: 'password', autoComplete: 'current-password' },
];

export function LoginPage() {
  return <AuthForm title="Entrar" submitLabel="Entrar" endpoint="/api/auth/login" fields={FIELDS} />;
}
