import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { failure, renderApp, success, user, type FakeResponse } from '../../test/render-app';
import type { MyTicket, TicketStatus } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const event = {
  id: 'evt_1',
  name: 'Jazz no Porão',
  venue: 'Bar do Zé',
  startsAt: '2030-12-05T23:30:00-03:00',
  priceCents: 10000,
  availableSeats: 2,
};
const purchases = `POST /api/events/${event.id}/purchases`;
const participant = { '/api/auth/me': success(user('participant')) };
const showcase = (availableSeats: number) => success([{ ...event, availableSeats }]);

async function fillAndBuy(number = '4000000000000001') {
  const actions = userEvent.setup();
  await actions.type(await screen.findByLabelText('Número do cartão'), number);
  await actions.click(screen.getByRole('button', { name: 'Comprar' }));
}

describe('compra na vitrine', () => {
  it('convida o visitante a entrar', async () => {
    renderApp('/', { '/api/events': showcase(2) });

    const link = await screen.findByRole('link', { name: 'Entrar para comprar' });

    expect(link.getAttribute('href')).toBe('/entrar');
    expect(screen.queryByLabelText('Número do cartão')).toBeNull();
  });

  it('não oferece compra ao organizador', async () => {
    renderApp('/', { '/api/events': showcase(2), '/api/auth/me': success(user('organizer')) });

    await screen.findByRole('link', { name: 'Meus eventos' });

    expect(screen.queryByRole('button', { name: 'Comprar' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Entrar para comprar' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Meus ingressos' })).toBeNull();
  });

  it.each(['visitante', 'participant', 'organizer'] as const)('mostra esgotado para %s', async (role) => {
    const me: Record<string, FakeResponse> = role === 'visitante' ? {} : { '/api/auth/me': success(user(role)) };
    renderApp('/', { '/api/events': showcase(0), ...me });

    expect(await screen.findByText('Ingressos esgotados')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Comprar' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Entrar para comprar' })).toBeNull();
  });

  it('envia o cartão e mantém a mensagem mesmo ao levar a última vaga', async () => {
    const routes: Record<string, FakeResponse> = {
      ...participant,
      '/api/events': showcase(1),
      [purchases]: success({ ticketId: 'tkt_1', code: 'ABCD1234', status: 'pending' }, 201),
    };
    const fetchMock = renderApp('/', routes);
    await screen.findByLabelText('Número do cartão');
    routes['/api/events'] = showcase(0);

    await fillAndBuy();

    expect(await screen.findByText('Ingressos esgotados')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Compra registrada. Acompanhe em Meus ingressos.');
    expect(screen.queryByRole('button', { name: 'Comprar' })).toBeNull();
    const sent = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1]?.body;
    expect(sent).toBe(JSON.stringify({ cardNumber: '4000000000000001' }));
  });

  it('esconde a mensagem de compra depois que o participante sai', async () => {
    renderApp('/', {
      ...participant,
      '/api/events': showcase(2),
      [purchases]: success({ ticketId: 'tkt_1', code: 'ABCD1234', status: 'pending' }, 201),
      'POST /api/auth/logout': success(null),
    });
    await fillAndBuy();
    await screen.findByRole('status');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Sair' }));

    expect(await screen.findByRole('link', { name: 'Entrar para comprar' })).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('em página aberta antes do cancelamento, avisa e tira o evento da vitrine', async () => {
    const routes: Record<string, FakeResponse> = {
      ...participant,
      '/api/events': showcase(2),
      [purchases]: failure(404, 'Recurso não encontrado.'),
    };
    renderApp('/', routes);
    await screen.findByLabelText('Número do cartão');
    routes['/api/events'] = success([]);

    await fillAndBuy();

    expect(await screen.findByText('Nenhum evento à venda no momento.')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('O evento "Jazz no Porão" não está mais à venda.');
    expect(screen.queryByRole('button', { name: 'Comprar' })).toBeNull();
  });

  it('em página desatualizada, mostra esgotado uma vez e recarrega a vitrine', async () => {
    const routes: Record<string, FakeResponse> = {
      ...participant,
      '/api/events': showcase(1),
      [purchases]: failure(409, 'Ingressos esgotados'),
    };
    renderApp('/', routes);
    await screen.findByLabelText('Número do cartão');
    routes['/api/events'] = showcase(0);

    await fillAndBuy();

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Comprar' })).toBeNull());
    expect(screen.getAllByText('Ingressos esgotados')).toHaveLength(1);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('mostra o erro de validação e não envia duas vezes', async () => {
    const fetchMock = renderApp('/', {
      ...participant,
      '/api/events': showcase(2),
      [purchases]: failure(422, 'O número do cartão deve ter exatamente 16 dígitos.'),
    });

    await fillAndBuy('4'.repeat(17));

    expect((await screen.findByRole('alert')).textContent).toContain('16 dígitos');
    expect(screen.getByLabelText<HTMLInputElement>('Número do cartão').value).toBe('4'.repeat(17));
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  });

  it('desabilita o botão durante o envio', async () => {
    renderApp('/', { ...participant, '/api/events': showcase(2) });
    await screen.findByLabelText('Número do cartão');
    vi.stubGlobal('fetch', () => new Promise<Response>(() => undefined));

    await fillAndBuy();

    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Comprar' }).disabled).toBe(true);
  });
});

describe('Meus ingressos', () => {
  const ticket = (status: TicketStatus, index: number): MyTicket => ({
    id: `tkt_${index}`,
    code: `CODIGO0${index}`,
    status,
    priceCents: 10000,
    event,
  });

  it('mostra evento, data, local, valor, status e código, com link no menu', async () => {
    const statuses: TicketStatus[] = ['pending', 'confirmed', 'declined', 'cancelled', 'refunded'];
    renderApp('/meus-ingressos', { ...participant, '/api/my/tickets': success(statuses.map(ticket)) });

    expect(await screen.findByText('CODIGO00')).toBeTruthy();
    for (const label of ['pendente', 'confirmado', 'recusado', 'cancelado', 'estornado']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    for (const text of [event.name, '05/12/2030 às 23:30', 'Bar do Zé', 'R$ 100,00']) {
      expect(screen.getAllByText(text)).toHaveLength(statuses.length);
    }
    expect(screen.getByRole('link', { name: 'Meus ingressos' }).getAttribute('href')).toBe('/meus-ingressos');
  });

  it('avisa quando não há ingressos', async () => {
    renderApp('/meus-ingressos', participant);

    expect(await screen.findByText('Você ainda não comprou ingressos.')).toBeTruthy();
  });

  it('leva o visitante ao login e nega o organizador', async () => {
    renderApp('/meus-ingressos', {});
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
    cleanup();

    renderApp('/meus-ingressos', { '/api/auth/me': success(user('organizer')) });
    expect(await screen.findByRole('heading', { name: 'Acesso negado' })).toBeTruthy();
  });
});
