/**
 * Versão de um erro segura para log. Falhas de banco carregam parâmetros da query e valores
 * de linhas (`params`, `detail`, `where`), que podem ter dados pessoais e hashes.
 */
export interface SafeError {
  type: string;
  message: string;
  stack: string;
  code?: string;
  query?: string;
  constraint?: string;
  table?: string;
  column?: string;
}

type ErrorFields = Error & Partial<Record<'code' | 'query' | 'severity' | 'constraint' | 'table' | 'column', string>>;

const OMITTED = '[omitido]';
const MAX_CAUSES = 5;

function causeChain(error: Error): ErrorFields[] {
  const chain: ErrorFields[] = [error];
  let cause = error.cause;
  while (cause instanceof Error && chain.length < MAX_CAUSES) {
    chain.push(cause);
    cause = cause.cause;
  }
  return chain;
}

// Drizzle expõe `query`/`params`; o erro do PostgreSQL expõe `severity`.
const isDatabaseError = (error: ErrorFields) => 'params' in error || error.severity !== undefined;

/** O PostgreSQL cita o valor recebido em algumas mensagens (`...: "valor"`, `value "valor" ...`). */
const withoutValues = (message: string) =>
  message.replace(/: ".*"/s, `: "${OMITTED}"`).replace(/\bvalue ".*"/s, `value "${OMITTED}"`);

/** Só as linhas de chamada: o cabeçalho do stack repete a mensagem original. */
function frames(error: Error): string {
  const stack = error.stack ?? '';
  const header = stack.indexOf(error.message);
  if (header < 0) return '';
  return stack
    .slice(header + error.message.length)
    .split('\n')
    .filter((line) => /^\s+at /.test(line))
    .join('\n');
}

function sanitizeDatabaseError(error: Error, chain: ErrorFields[]): SafeError & Record<string, unknown> {
  const root = chain.at(-1) as ErrorFields;
  // Sem causa, a própria mensagem do Drizzle traria `params:`.
  const message = 'params' in root ? 'Falha na consulta ao banco.' : withoutValues(root.message);
  return {
    type: root.constructor.name,
    message,
    stack: frames(error),
    code: root.code,
    query: chain.find((item) => item.query !== undefined)?.query,
    constraint: root.constraint,
    table: root.table,
    column: root.column,
  };
}

export function sanitizeError(error: unknown): SafeError & Record<string, unknown> {
  // O que não é `Error` pode ser qualquer dado: só o tipo é registrado.
  if (!(error instanceof Error)) return { type: typeof error, message: 'Erro não identificado.', stack: '' };
  const chain = causeChain(error);
  if (chain.some(isDatabaseError)) return sanitizeDatabaseError(error, chain);
  const { code } = error as ErrorFields;
  return { type: error.constructor.name, message: error.message, stack: error.stack ?? '', code };
}
