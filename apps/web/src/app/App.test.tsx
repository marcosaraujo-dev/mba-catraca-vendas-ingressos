import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { failure, renderApp, success, user } from '../test/render-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const me = '/api/auth/me';
const heading = (name: string) => screen.findByRole('heading', { name });

describe('área do organizador', () => {
  it('leva o visitante ao login', async () => {
    renderApp('/organizador/eventos', {});

    expect(await heading('Entrar')).toBeTruthy();
  });

  it('mostra "Acesso negado" ao participante', async () => {
    renderApp('/organizador/eventos', { [me]: success(user('participant')) });

    expect(await heading('Acesso negado')).toBeTruthy();
  });

  it('abre a área para o organizador, com nome e "Sair" no cabeçalho', async () => {
    renderApp('/organizador/eventos', { [me]: success(user('organizer')) });

    expect(await heading('Meus eventos')).toBeTruthy();
    expect(screen.getByText('Fulano')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sair' })).toBeTruthy();
  });
});

describe('logout em rota protegida', () => {
  it('vai para a vitrine, sem levar o próximo usuário para a rota anterior', async () => {
    const actions = userEvent.setup();
    renderApp('/organizador/eventos', {
      [me]: success(user('organizer')),
      '/api/auth/logout': success(null),
      '/api/auth/login': success(user('participant')),
    });

    await actions.click(await screen.findByRole('button', { name: 'Sair' }));

    expect(await heading('Eventos')).toBeTruthy();
    await actions.click(await screen.findByRole('link', { name: 'Entrar' }));
    await actions.type(screen.getByLabelText('E-mail'), 'p@teste.dev');
    await actions.type(screen.getByLabelText('Senha'), 'segredo1');
    await actions.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await heading('Eventos')).toBeTruthy();
  });
});

describe('falha no logout', () => {
  it('mantém a sessão na tela e mostra a mensagem de erro', async () => {
    const actions = userEvent.setup();
    renderApp('/organizador/eventos', {
      [me]: success(user('organizer')),
      '/api/auth/logout': failure(500, 'Erro interno'),
    });

    await actions.click(await screen.findByRole('button', { name: 'Sair' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível sair');
    expect(screen.getByText('Fulano')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Meus eventos' })).toBeTruthy();
  });
});

describe('cadastro e login', () => {
  it('mostra todos os erros devolvidos pela API', async () => {
    const actions = userEvent.setup();
    renderApp('/cadastro', { '/api/auth/signup': failure(422, 'O nome é obrigatório.', 'A senha é obrigatória.') });

    await actions.click(await screen.findByRole('button', { name: 'Cadastrar' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('O nome é obrigatório.');
    expect(alert.textContent).toContain('A senha é obrigatória.');
  });

  it('cria a conta, mostra o usuário e permite sair', async () => {
    const actions = userEvent.setup();
    const fetchMock = renderApp('/cadastro', {
      '/api/auth/signup': success(user('participant'), 201),
      '/api/auth/logout': success(null),
    });

    await actions.type(await screen.findByLabelText('Nome'), 'Fulano');
    await actions.type(screen.getByLabelText('E-mail'), 'f@teste.dev');
    await actions.type(screen.getByLabelText('Senha'), 'segredo1');
    await actions.click(screen.getByRole('button', { name: 'Cadastrar' }));

    expect(await heading('Eventos')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/signup',
      expect.objectContaining({ body: JSON.stringify({ name: 'Fulano', email: 'f@teste.dev', password: 'segredo1' }) }),
    );
    await actions.click(screen.getByRole('button', { name: 'Sair' }));
    expect(await screen.findByRole('link', { name: 'Entrar' })).toBeTruthy();
  });

  it('leva o organizador à própria área depois de entrar', async () => {
    const actions = userEvent.setup();
    renderApp('/entrar', { '/api/auth/login': success(user('organizer')) });

    await actions.type(await screen.findByLabelText('E-mail'), 'o@teste.dev');
    await actions.type(screen.getByLabelText('Senha'), 'segredo1');
    await actions.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await heading('Meus eventos')).toBeTruthy();
  });
});
