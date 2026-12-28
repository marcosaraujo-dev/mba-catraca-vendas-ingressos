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
const dashboardUrl = `${detail}/dashboard`;
const numbers = { confirmed: 3, pending: 1, checkIns: 2, availableSeats: 4, revenueCents: 35000, refunded: 5 };

function open(status = 'published', extra: Record<string, FakeResponse> = {}) {
  const routes: Record<string, FakeResponse> = {
    '/api/auth/me': success(user('organizer')),
    [detail]: success({ ...event, status }),
    [dashboardUrl]: success(numbers),
    ...extra,
  };
  renderApp(`/organizador/eventos/${event.id}`, routes);
  return { routes, actions: userEvent.setup() };
}

function section() {
  const element = document.querySelector<HTMLElement>('[data-slot="dashboard"]');
  if (!element) throw new Error('Seção do painel ausente.');
  return element;
}

/** Pares de rótulo e valor, na ordem da tela. */
const shown = () =>
  [...section().querySelectorAll('dt')].map((term) => [term.textContent, term.nextElementSibling?.textContent]);

const values = () => shown().map(([, value]) => value);

describe('painel na página de gestão', () => {
  it('mostra os seis rótulos, na ordem da spec, com a receita em reais', async () => {
    open();

    expect(await screen.findByRole('heading', { name: 'Painel' })).toBeTruthy();
    await waitFor(() =>
      expect(shown()).toEqual([
        ['Confirmados', '3'],
        ['Pendentes', '1'],
        ['Check-ins', '2'],
        ['Vagas disponíveis', '4'],
        ['Receita', 'R$ 350,00'],
        ['Estornados', '5'],
      ]),
    );
  });

  it('mostra o erro da leitura sem derrubar o resto da página', async () => {
    open('published', { [dashboardUrl]: failure(500, 'Falha inesperada.') });

    expect((await within(await waitFor(section)).findByRole('alert')).textContent).toBe('Falha inesperada.');
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeTruthy();
    expect(screen.getByLabelText('Código do ingresso')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar evento' })).toBeTruthy();
  });

  it('carrega de novo depois de uma edição salva', async () => {
    const { routes, actions } = open('published', { [`PUT ${detail}`]: success(event) });
    await waitFor(() => expect(values()[3]).toBe('4'));
    routes[detail] = success({ ...event, capacity: 8 });
    routes[dashboardUrl] = success({ ...numbers, availableSeats: 7 });

    await actions.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(values()[3]).toBe('7'));
  });

  it('carrega de novo depois de publicar', async () => {
    const { routes, actions } = open('draft', { [`POST ${detail}/publish`]: success(event) });
    await waitFor(() => expect(values()[0]).toBe('3'));
    routes[detail] = success(event);
    routes[dashboardUrl] = success({ ...numbers, confirmed: 9 });

    await actions.click(screen.getByRole('button', { name: 'Publicar' }));

    await waitFor(() => expect(values()[0]).toBe('9'));
  });

  it('carrega de novo depois de cancelar', async () => {
    const { routes, actions } = open('published', { [`POST ${detail}/cancel`]: success({}) });
    await waitFor(() => expect(values()[0]).toBe('3'));
    routes[detail] = success({ ...event, status: 'cancelled' });
    routes[dashboardUrl] = success({
      confirmed: 0,
      pending: 0,
      checkIns: 0,
      availableSeats: 0,
      revenueCents: 0,
      refunded: 3,
    });

    await actions.click(screen.getByRole('button', { name: 'Cancelar evento' }));
    await actions.click(screen.getByRole('button', { name: 'Confirmar cancelamento' }));

    await waitFor(() => expect(values()).toEqual(['0', '0', '0', '0', 'R$ 0,00', '3']));
  });
});
