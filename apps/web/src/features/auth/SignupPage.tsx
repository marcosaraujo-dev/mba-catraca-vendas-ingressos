import { AuthForm, type Field } from './AuthForm';

const FIELDS: Field[] = [
  { name: 'name', label: 'Nome', type: 'text', autoComplete: 'name' },
  { name: 'email', label: 'E-mail', type: 'email', autoComplete: 'email' },
  { name: 'password', label: 'Senha', type: 'password', autoComplete: 'new-password' },
];

export function SignupPage() {
  return <AuthForm title="Criar conta" submitLabel="Cadastrar" endpoint="/api/auth/signup" fields={FIELDS} />;
}
