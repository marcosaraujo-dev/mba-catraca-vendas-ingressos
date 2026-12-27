import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { App } from '../app/App';
import type { User } from '../app/session-context';

export interface FakeResponse {
  status: number;
  body: object;
}

export const success = (data: unknown, status = 200): FakeResponse => ({ status, body: { success: true, data } });

export const failure = (status: number, ...messages: string[]): FakeResponse => ({
  status,
  body: { success: false, errors: messages.map((message) => ({ code: 'TESTE', message })) },
});

export const user = (role: User['role']): User => ({ id: 'usr_1', name: 'Fulano', email: 'f@teste.dev', role });

// Listas carregadas pelas páginas: vazias, a menos que o teste diga outra coisa.
const DEFAULTS: Record<string, FakeResponse> = {
  'GET /api/events': success([]),
  'GET /api/organizer/events': success([]),
  'GET /api/my/tickets': success([]),
};

/**
 * Renderiza a aplicação em `path` com o `fetch` respondendo conforme `routes`.
 * A chave é a URL ou `MÉTODO URL`; a segunda tem prioridade.
 */
export function renderApp(path: string, routes: Record<string, FakeResponse>) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    const response = routes[key] ?? routes[url] ?? DEFAULTS[key] ?? failure(401, 'Sem sessão');
    return Promise.resolve(new Response(JSON.stringify(response.body), { status: response.status }));
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  return fetchMock;
}
