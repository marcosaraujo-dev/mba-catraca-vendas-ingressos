import { z } from 'zod';

const REQUIRED = 'Informe o código do ingresso.';

// Sem limite de tamanho nem de formato: texto que não é um código é um resultado da leitura, não um erro.
export const checkInSchema = z.object({
  code: z.string({ error: REQUIRED }).trim().min(1, REQUIRED),
});

export type CheckInInput = z.infer<typeof checkInSchema>;
