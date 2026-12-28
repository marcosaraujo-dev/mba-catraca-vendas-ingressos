import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { failure, renderApp, success, user, type FakeResponse } from '../../../test/render-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const event = {
  id: 'evt_1',
  name: 'Jazz no Porão',
  venue: 'Bar do Zé',
  startsAt: '2030-12-05T23:30:00-03:00',
  capacity: 5,
  priceCents: 10000,
  status: 'published',
};
const detail = `/api/organizer/events/${event.id}`;
const dashboard = success({ confirmed: 0, pending: 0, checkIns: 0, availableSeats: 5, revenueCents: 0, refunded: 0 });
const checkins = `POST ${detail}/checkins`;
const granted = success({ outcome: 'granted', message: 'Entrada liberada' });
const used = success({ outcome: 'already_used', message: 'Ingresso já utilizado' });

function open(status = 'published', extra: Record<string, FakeResponse> = {}) {
  const routes: Record<string, FakeResponse> = {
    '/api/auth/me': success(user('organizer')),
    [detail]: success({ ...event, status }),
    [`${detail}/dashboard`]: dashboard,
    ...extra,
  };
  const fetchMock = renderApp(`/organizador/eventos/${event.id}`, routes);
  const posts = () => fetchMock.mock.calls.filter(([url, init]) => init?.method === 'POST' && url.endsWith('checkins'));
  return { routes, fetchMock, posts, actions: userEvent.setup() };
}

const field = () => screen.findByLabelText<HTMLInputElement>('Código do ingresso');
const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Validar' });
const section = () => {
  const element = document.querySelector<HTMLElement>('[data-slot="checkin"]');
  if (!element) throw new Error('Seção de check-in ausente.');
  return within(element);
};
const message = () => section().queryByRole('status')?.textContent ?? null;

/** Segura a resposta da próxima requisição até o teste liberar. */
function holdNext(fetchMock: ReturnType<typeof open>['fetchMock']) {
  let release: (response: FakeResponse) => void = () => undefined;
  fetchMock.mockImplementationOnce(
    () =>
      new Promise<Response>((resolve) => {
        release = ({ status, body }) => resolve(new Response(JSON.stringify(body), { status }));
      }),
  );
  return (response: FakeResponse) => release(response);
}

describe('check-in na página de gestão', () => {
  it('não mostra o campo no rascunho e passa a mostrar depois de publicar', async () => {
    const { routes, actions } = open('draft', { [`POST ${detail}/publish`]: success(event) });
    const publish = await screen.findByRole('button', { name: 'Publicar' });
    expect(screen.queryByLabelText('Código do ingresso')).toBeNull();
    routes[detail] = success(event);

    await actions.click(publish);

    expect(await field()).toBeTruthy();
  });

  it('mostra o campo em evento cancelado', async () => {
    open('cancelled');

    expect(await field()).toBeTruthy();
  });

  it('mostra só a mensagem da última leitura e limpa o campo', async () => {
    const { routes, fetchMock, posts, actions } = open('published', { [checkins]: granted });
    await actions.type(await field(), 'ABCD1234{Enter}');

    await waitFor(() => expect(message()).toBe('Entrada liberada'));
    expect((await field()).value).toBe('');
    expect(posts()[0]?.[1]?.body).toBe(JSON.stringify({ code: 'ABCD1234' }));

    routes[checkins] = used;
    const release = holdNext(fetchMock);
    await actions.type(await field(), 'ABCD1234');
    await actions.click(button());

    expect(message()).toBeNull();
    release(used);
    await waitFor(() => expect(message()).toBe('Ingresso já utilizado'));
    expect(section().getAllByRole('status')).toHaveLength(1);
    expect((await field()).value).toBe('');
  });

  it('não dispara outra leitura enquanto a primeira está em andamento', async () => {
    const { fetchMock, posts, actions } = open();
    await actions.type(await field(), 'ABCD1234');
    const release = holdNext(fetchMock);

    await actions.dblClick(button());
    await actions.type(await field(), '{Enter}{Enter}');

    expect(button().disabled).toBe(true);
    expect((await field()).readOnly).toBe(true);
    release(granted);
    await waitFor(() => expect(message()).toBe('Entrada liberada'));
    expect(posts()).toHaveLength(1);
    expect(button().disabled).toBe(false);
  });

  it('mantém a mensagem quando o segundo clique chega depois da resposta', async () => {
    const { posts, actions } = open('published', { [checkins]: granted });
    await actions.type(await field(), 'ABCD1234');

    await actions.dblClick(button());
    await actions.type(await field(), '{Enter}');

    await waitFor(() => expect(message()).toBe('Entrada liberada'));
    expect(posts()).toHaveLength(1);
  });

  it('mostra o erro da API, mantém o código e o limpa do erro na leitura seguinte', async () => {
    const { routes, actions } = open('published', { [checkins]: failure(422, 'Informe o código do ingresso.') });
    await actions.type(await field(), 'ABCD1234{Enter}');

    expect((await section().findByRole('alert')).textContent).toBe('Informe o código do ingresso.');
    expect((await field()).value).toBe('ABCD1234');
    expect(message()).toBeNull();

    routes[checkins] = granted;
    await actions.click(button());

    await waitFor(() => expect(message()).toBe('Entrada liberada'));
    expect(section().queryByRole('alert')).toBeNull();
  });
});
