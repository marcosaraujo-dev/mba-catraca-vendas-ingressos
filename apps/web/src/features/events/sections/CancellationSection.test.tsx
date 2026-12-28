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
const cancelUrl = `${detail}/cancel`;
const cancelled = success({ ...event, status: 'cancelled' });
const done = success({ id: event.id, status: 'cancelled', refunded: 1, cancelled: 0 });

function open(status = 'published', extra: Record<string, FakeResponse> = {}) {
  const routes: Record<string, FakeResponse> = {
    '/api/auth/me': success(user('organizer')),
    [detail]: success({ ...event, status }),
    [`${detail}/dashboard`]: dashboard,
    [`POST ${cancelUrl}`]: done,
    ...extra,
  };
  const fetchMock = renderApp(`/organizador/eventos/${event.id}`, routes);
  const calls = () => fetchMock.mock.calls.filter(([url]) => url === cancelUrl);
  return { routes, fetchMock, calls, actions: userEvent.setup() };
}

const ask = () => screen.findByRole('button', { name: 'Cancelar evento' });
const confirmButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Confirmar cancelamento' });
const query = (name: string) => screen.queryByRole('button', { name });
const section = () => {
  const element = document.querySelector<HTMLElement>('[data-slot="cancellation"]');
  if (!element) throw new Error('Seção de cancelamento ausente.');
  return within(element);
};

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

describe('cancelamento na página de gestão', () => {
  it.each(['draft', 'cancelled'])('não mostra o botão em evento %s', async (status) => {
    open(status);
    await screen.findByRole('heading', { name: 'Jazz no Porão' });

    expect(query('Cancelar evento')).toBeNull();
  });

  it('avisa que é irreversível e, em "Voltar", não envia nada', async () => {
    const { calls, actions } = open();

    await actions.click(await ask());
    expect(section().getByText(/irreversível/)).toBeTruthy();
    await actions.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(query('Confirmar cancelamento')).toBeNull();
    expect(query('Cancelar evento')).toBeTruthy();
    expect(calls()).toEqual([]);
  });

  it('não confirma com o duplo clique em "Cancelar evento"', async () => {
    const { calls, actions } = open();

    await actions.dblClick(await ask());

    expect(calls()).toEqual([]);
  });

  it('cancela e mostra o evento sem formulário e sem botões', async () => {
    const { routes, calls, actions } = open();
    await actions.click(await ask());
    routes[detail] = cancelled;

    await actions.click(confirmButton());

    expect(await screen.findByText('Cancelado')).toBeTruthy();
    expect(calls()).toEqual([[cancelUrl, expect.objectContaining({ method: 'POST', body: undefined })]]);
    for (const name of ['Cancelar evento', 'Confirmar cancelamento', 'Salvar', 'Publicar']) {
      expect(query(name)).toBeNull();
    }
    expect(screen.queryByText('Evento cancelado')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('envia uma única vez, mesmo com cliques durante o envio e durante a recarga', async () => {
    const { routes, fetchMock, calls, actions } = open();
    await actions.click(await ask());
    const releaseCancel = holdNext(fetchMock);
    const button = confirmButton();

    await actions.dblClick(button);
    await actions.type(button, '{Enter}');
    const releaseReload = holdNext(fetchMock);
    routes[detail] = cancelled;
    releaseCancel(done);
    await waitFor(() => expect(fetchMock.mock.calls.at(-1)?.[0]).toBe(detail));
    await actions.click(button);
    releaseReload(cancelled);

    expect(await screen.findByText('Cancelado')).toBeTruthy();
    expect(calls()).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('no 409, recarrega o evento e mantém a mensagem', async () => {
    const { routes, actions } = open('published', {
      [`POST ${cancelUrl}`]: failure(409, 'Este evento já foi cancelado.'),
    });
    await actions.click(await ask());
    routes[detail] = cancelled;

    await actions.click(confirmButton());

    expect(await screen.findByText('Cancelado')).toBeTruthy();
    expect(section().getByRole('alert').textContent).toBe('Este evento já foi cancelado.');
    expect(query('Cancelar evento')).toBeNull();
  });

  it('em outro erro, mantém a confirmação para tentar de novo', async () => {
    const { routes, calls, actions } = open('published', { [`POST ${cancelUrl}`]: failure(500, 'Falha inesperada.') });
    await actions.click(await ask());
    await actions.click(confirmButton());
    expect((await section().findByRole('alert')).textContent).toBe('Falha inesperada.');
    routes[`POST ${cancelUrl}`] = done;
    routes[detail] = cancelled;

    await actions.click(confirmButton());

    expect(await screen.findByText('Cancelado')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(calls()).toHaveLength(2);
  });
});

describe('mensagens antigas em evento cancelado', () => {
  async function cancelNow({ routes, actions }: ReturnType<typeof open>) {
    routes[detail] = cancelled;
    await actions.click(await ask());
    await actions.click(confirmButton());
    await screen.findByText('Cancelado');
  }

  it('não sobra "Evento publicado."', async () => {
    const page = open('draft', { [`POST ${detail}/publish`]: success(event) });
    const publish = await screen.findByRole('button', { name: 'Publicar' });
    page.routes[detail] = success(event);
    await page.actions.click(publish);
    expect(await screen.findByText('Evento publicado.')).toBeTruthy();

    await cancelNow(page);

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('não sobra "Alterações salvas."', async () => {
    const page = open('published', { [`PUT ${detail}`]: success(event) });
    await page.actions.click(await screen.findByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Alterações salvas.')).toBeTruthy();

    await cancelNow(page);

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('não sobra o resultado do check-in, e uma nova leitura continua aparecendo', async () => {
    const checkins = `POST ${detail}/checkins`;
    const page = open('published', { [checkins]: success({ outcome: 'granted', message: 'Entrada liberada' }) });
    await page.actions.type(await screen.findByLabelText('Código do ingresso'), 'ABCD1234{Enter}');
    expect(await screen.findByText('Entrada liberada')).toBeTruthy();

    await cancelNow(page);

    expect(screen.queryByText('Entrada liberada')).toBeNull();
    page.routes[checkins] = success({ outcome: 'event_cancelled', message: 'Evento cancelado' });
    await page.actions.type(screen.getByLabelText('Código do ingresso'), 'ABCD1234{Enter}');
    expect(await screen.findByText('Evento cancelado')).toBeTruthy();
  });
});
