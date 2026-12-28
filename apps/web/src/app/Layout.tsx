import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useSession } from './session-context';

function AccountMenu() {
  const { loading, user, signOut } = useSession();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  if (loading) return null;
  if (!user) {
    return (
      <>
        <NavLink to="/entrar">Entrar</NavLink> <NavLink to="/cadastro">Criar conta</NavLink>
      </>
    );
  }
  async function leave() {
    setFailed(false);
    setFailed(!(await signOut(() => void navigate('/'))));
  }

  return (
    <>
      {user.role === 'organizer' && <NavLink to="/organizador/eventos" end>Meus eventos</NavLink>}
      {user.role === 'participant' && <NavLink to="/meus-ingressos">Meus ingressos</NavLink>}
      <span className="header__user">{user.name}</span>
      <button type="button" className="btn btn--on-primary" onClick={() => void leave()}>
        Sair
      </button>
      {failed && <p role="alert" className="alert alert--danger header__error">Não foi possível sair. Tente novamente.</p>}
    </>
  );
}

export function Layout() {
  return (
    <>
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="header">
        <nav className="header__nav">
          <Link to="/" className="header__brand">
            Catraca
          </Link>
          <AccountMenu />
        </nav>
      </header>
      <main id="conteudo" className="main" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  );
}
