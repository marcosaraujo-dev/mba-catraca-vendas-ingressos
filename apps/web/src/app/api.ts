/** Cliente HTTP da API interna (envelope `{ success, data, errors }`). */
export interface ApiError {
  field?: string;
  code: string;
  message: string;
}

export type ApiResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; errors: ApiError[] };

interface Envelope<T> {
  success: boolean;
  data?: T;
  errors?: ApiError[];
}

const CONNECTION_ERROR: ApiError = {
  code: 'CONNECTION_ERROR',
  message: 'Não foi possível falar com o servidor. Tente novamente.',
};

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<ApiResult<T>> {
  const hasBody = options.body !== undefined;
  try {
    const response = await fetch(path, {
      method: options.method ?? 'GET',
      headers: hasBody ? { 'content-type': 'application/json' } : undefined,
      body: hasBody ? JSON.stringify(options.body) : undefined,
    });
    const envelope = (await response.json()) as Envelope<T>;
    if (envelope.success) return { ok: true, status: response.status, data: envelope.data as T };
    return { ok: false, status: response.status, errors: envelope.errors ?? [CONNECTION_ERROR] };
  } catch {
    return { ok: false, status: 0, errors: [CONNECTION_ERROR] };
  }
}
