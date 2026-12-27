import { z } from 'zod';

export const MAX_TEXT = 200;
export const MAX_CAPACITY = 1_000_000;
export const MAX_PRICE_CENTS = 100_000_000;
// Depois do ano 9999 o PostgreSQL não aceita o que `toISOString` gera.
const MAX_STARTS_AT = Date.parse('9999-12-31T23:59:59Z');

const requiredText = (required: string, tooLong: string) =>
  z.string({ error: required }).trim().min(1, required).max(MAX_TEXT, tooLong);

/** Um único erro por campo, qualquer que seja o motivo da recusa. */
const integerBetween = (min: number, max: number, message: string) =>
  z
    .number({ error: message })
    .refine((value) => Number.isInteger(value) && value >= min && value <= max, { error: message });

const startsAt = z.iso
  .datetime({ offset: true, error: 'Informe data e hora válidas, com fuso (ISO 8601).' })
  // O `pipe` só confere o futuro quando o formato já é válido.
  .pipe(
    z
      .string()
      .refine((value) => Date.parse(value) > Date.now(), { error: 'O início deve estar no futuro.' })
      .refine((value) => !(Date.parse(value) > MAX_STARTS_AT), { error: 'A data de início é distante demais.' }),
  )
  .transform((value) => new Date(value));

// O status não faz parte do contrato: campos extras como `status` são descartados.
export const eventSchema = z.object({
  name: requiredText('O nome é obrigatório.', `O nome deve ter no máximo ${MAX_TEXT} caracteres.`),
  venue: requiredText('O local é obrigatório.', `O local deve ter no máximo ${MAX_TEXT} caracteres.`),
  startsAt,
  capacity: integerBetween(1, MAX_CAPACITY, `A lotação deve ser um número inteiro de 1 a ${MAX_CAPACITY}.`),
  priceCents: integerBetween(1, MAX_PRICE_CENTS, 'O preço deve ser de R$ 0,01 a R$ 1.000.000,00.'),
});

export type EventInput = z.infer<typeof eventSchema>;
