export interface AppError {
  field?: string;
  code: string;
  message: string;
}

export type ErrorKind = 'validation' | 'unauthorized' | 'forbidden' | 'not_found' | 'conflict';

export type Result<T> = { ok: true; data: T } | { ok: false; kind: ErrorKind; errors: AppError[] };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });

export const fail = <T = never>(kind: ErrorKind, errors: AppError[]): Result<T> => ({
  ok: false,
  kind,
  errors,
});
