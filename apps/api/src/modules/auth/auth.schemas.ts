import { z } from 'zod';

const MIN_PASSWORD = 6;
const MAX_PASSWORD = 200;
const MAX_NAME = 120;
/** Maior endereço aceito pelo SMTP; acima disso o índice único do banco também falha. */
const MAX_EMAIL = 254;

const requiredText = (message: string) => z.string({ error: message });

const email = requiredText('O e-mail é obrigatório.').trim().toLowerCase();

// O papel não faz parte do contrato: campos extras como `role` são descartados.
export const signupSchema = z.object({
  name: requiredText('O nome é obrigatório.')
    .trim()
    .min(1, 'O nome é obrigatório.')
    .max(MAX_NAME, `O nome deve ter no máximo ${MAX_NAME} caracteres.`),
  email: email
    .pipe(z.string().max(MAX_EMAIL, `O e-mail deve ter no máximo ${MAX_EMAIL} caracteres.`))
    .pipe(z.email('Informe um e-mail válido.')),
  password: requiredText('A senha é obrigatória.')
    .min(MIN_PASSWORD, `A senha deve ter no mínimo ${MIN_PASSWORD} caracteres.`)
    .max(MAX_PASSWORD, `A senha deve ter no máximo ${MAX_PASSWORD} caracteres.`),
});

export const loginSchema = z.object({
  email: email.min(1, 'O e-mail é obrigatório.'),
  password: requiredText('A senha é obrigatória.').min(1, 'A senha é obrigatória.').max(MAX_PASSWORD, 'Senha longa demais.'),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
