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

/** Renderiza a aplicação em `path` com o `fetch` respondendo conforme `routes`. */
export function renderApp(path: string, routes: Record<string, FakeResponse>) {
  const fetchMock = vi.fn((url: string) => {
    const response = routes[url] ?? failure(401, 'Sem sessão');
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
