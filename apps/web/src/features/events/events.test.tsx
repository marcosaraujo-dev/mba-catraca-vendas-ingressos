import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { failure, renderApp, success, user } from '../../test/render-app';
import { formatDateTime, formatMoney, parsePrice, priceInputValue, toStartsAt } from './format';
import type { OrganizerEvent } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const me = { '/api/auth/me': success(user('organizer')) };
const list = '/api/organizer/events';
const event: OrganizerEvent = {
  id: 'evt_1',
  name: 'Jazz no Porão',
  venue: 'Bar do Zé',
  startsAt: '2030-12-05T23:30:00-03:00',
  capacity: 2,
  priceCents: 10000,
  status: 'draft',
};
const url = `${list}/${event.id}`;
const dashboard = {
  [`${url}/dashboard`]: success({ confirmed: 0, pending: 0, checkIns: 0, availableSeats: 2, revenueCents: 0, refunded: 0 }),
};

const sentBody = (fetchMock: ReturnType<typeof renderApp>, method: string) => {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === method);
  return JSON.parse(call?.[1]?.body as string) as object;
};

describe('formatos', () => {
  it('converte reais em centavos e recusa o que não é preço', () => {
    expect(['100', '100,00', '1.234,50', '0,5'].map(parsePrice)).toEqual([10000, 10000, 123450, 50]);
    expect(['', '100.00', '1,234', '-1', 'R$ 1'].map(parsePrice)).toEqual([null, null, null, null, null]);
  });

  it('exibe valor com espaço comum e a data sem depender do fuso do navegador', () => {
    expect(formatMoney(10000)).toBe('R$ 100,00');
    expect(priceInputValue(123450)).toBe('1.234,50');
    expect(formatDateTime(event.startsAt)).toBe('05/12/2030 às 23:30');
    expect(toStartsAt('2030-12-05', '23:30')).toBe(event.startsAt);
    expect(toStartsAt('2030-12-05', '')).toBe('');
  });
});

describe('vitrine', () => {
  it('mostra nome, data e hora, local e preço, com o espaço da compra', async () => {
    renderApp('/', { '/api/events': success([{ ...event, availableSeats: 2 }]) });

    expect(await screen.findByRole('heading', { name: event.name })).toBeTruthy();
    for (const text of ['05/12/2030 às 23:30', 'Bar do Zé', 'R$ 100,00']) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(document.querySelector('[data-slot="purchase"]')).toBeTruthy();
  });
});

describe('lista do organizador', () => {
  it('envia o formulário convertido e mostra todos os erros', async () => {
    const actions = userEvent.setup();
    const fetchMock = renderApp('/organizador/eventos', {
      ...me,
      [`POST ${list}`]: failure(422, 'O nome é obrigatório.', 'O preço é inválido.'),
    });

    await actions.type(await screen.findByLabelText('Local'), 'Bar');
    await actions.type(screen.getByLabelText('Data'), '2030-12-05');
    await actions.type(screen.getByLabelText('Horário'), '23:30');
    await actions.type(screen.getByLabelText('Lotação'), '2');
    await actions.type(screen.getByLabelText('Preço (R$)'), '100,00');
    await actions.click(screen.getByRole('button', { name: 'Criar evento' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('O nome é obrigatório.');
    expect(alert.textContent).toContain('O preço é inválido.');
    expect(sentBody(fetchMock, 'POST')).toEqual({
      name: '',
      venue: 'Bar',
      startsAt: event.startsAt,
      capacity: 2,
      priceCents: 10000,
    });
    expect(screen.getByLabelText<HTMLInputElement>('Local').value).toBe('Bar');
  });
});

describe('página de gestão', () => {
  it('preenche o formulário, publica e monta os espaços das próximas seções', async () => {
    const actions = userEvent.setup();
    const fetchMock = renderApp(`/organizador/eventos/${event.id}`, {
      ...me,
      ...dashboard,
      [url]: success(event),
      [`POST ${url}/publish`]: success({ ...event, status: 'published' }),
    });

    expect((await screen.findByLabelText<HTMLInputElement>('Preço (R$)')).value).toBe('100,00');
    expect(screen.getByLabelText<HTMLInputElement>('Horário').value).toBe('23:30');
    for (const slot of ['dashboard', 'checkin', 'cancellation']) {
      expect(document.querySelector(`[data-slot="${slot}"]`)).toBeTruthy();
    }

    await actions.click(screen.getByRole('button', { name: 'Publicar' }));

    expect((await screen.findByRole('status')).textContent).toBe('Evento publicado.');
    expect(fetchMock).toHaveBeenCalledWith(`${url}/publish`, expect.objectContaining({ method: 'POST' }));
  });

  it('salva as alterações', async () => {
    const actions = userEvent.setup();
    const fetchMock = renderApp(`/organizador/eventos/${event.id}`, { ...me, ...dashboard, [url]: success(event) });

    const price = await screen.findByLabelText('Preço (R$)');
    await actions.clear(price);
    await actions.type(price, '150,00');
    await actions.click(screen.getByRole('button', { name: 'Salvar' }));

    expect((await screen.findByRole('status')).textContent).toBe('Alterações salvas.');
    expect(sentBody(fetchMock, 'PUT')).toMatchObject({ priceCents: 15000, startsAt: event.startsAt });
  });

  it('mantém a mensagem do 409 quando o evento foi cancelado com a página aberta', async () => {
    const actions = userEvent.setup();
    const routes: Parameters<typeof renderApp>[1] = {
      ...me,
      ...dashboard,
      [url]: success(event),
      [`PUT ${url}`]: failure(409, 'Evento cancelado não pode ser alterado.'),
    };
    renderApp(`/organizador/eventos/${event.id}`, routes);

    const save = await screen.findByRole('button', { name: 'Salvar' });
    routes[url] = success({ ...event, status: 'cancelled' });
    await actions.click(save);

    expect(await screen.findByText('Cancelado')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Evento cancelado não pode ser alterado.');
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull();
  });

  it('mostra "Não encontrado" para evento alheio ou inexistente', async () => {
    renderApp('/organizador/eventos/evt_alheio', {
      ...me,
      [`${list}/evt_alheio`]: failure(404, 'Recurso não encontrado.'),
    });

    expect(await screen.findByRole('heading', { name: 'Não encontrado' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull();
  });
});
