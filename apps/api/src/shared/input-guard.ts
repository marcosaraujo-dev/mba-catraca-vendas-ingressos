import type { FastifyRequest } from 'fastify';

const NUL = String.fromCharCode(0);

export type InputSource = 'params' | 'query' | 'body';

/** Erro 422 lançado para o `setErrorHandler` do módulo formatar no próprio contrato. */
export class InvalidCharacterError extends Error {
  readonly statusCode = 422;
  readonly code = 'INVALID_CHARACTER';

  constructor(
    readonly field: string,
    readonly source: InputSource,
  ) {
    super('O texto contém um caractere não permitido.');
  }
}

/** Caminho do primeiro texto (chave ou valor) com byte NUL, que o PostgreSQL não aceita. */
function findNul(input: unknown): string | null {
  // Iterativo: um JSON muito aninhado não estoura a pilha.
  const pending: [string, unknown][] = [['', input]];
  for (let next = pending.pop(); next; next = pending.pop()) {
    const [path, value] = next;
    if (typeof value === 'string' && value.includes(NUL)) return path;
    if (typeof value !== 'object' || value === null) continue;
    for (const [key, child] of Object.entries(value)) {
      if (key.includes(NUL)) return path;
      pending.push([path ? `${path}.${key}` : key, child]);
    }
  }
  return null;
}

export const hasNul = (input: unknown): boolean => findNul(input) !== null;

export function rejectNulBytes(request: FastifyRequest): Promise<void> {
  const inputs = [['params', request.params], ['query', request.query], ['body', request.body]] as const;
  for (const [source, input] of inputs) {
    const field = findNul(input);
    if (field !== null) return Promise.reject(new InvalidCharacterError(field, source));
  }
  return Promise.resolve();
}
