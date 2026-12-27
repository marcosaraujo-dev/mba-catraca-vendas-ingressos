import { useCallback, useEffect, useState } from 'react';
import { api, type ApiResult } from './api';

/** Carrega um recurso da API interna. `result` é `null` até a primeira resposta. */
export function useLoad<T>(path: string) {
  const [result, setResult] = useState<ApiResult<T> | null>(null);
  const reload = useCallback(async () => setResult(await api<T>(path)), [path]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { result, reload };
}
