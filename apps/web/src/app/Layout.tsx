import { useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router';
import { useSession } from './session-context';

function AccountMenu() {
  const { loading, user, signOut } = useSession();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  if (loading) return null;
  if (!user) {
    return (
      <>
        <Link to="/entrar">Entrar</Link> <Link to="/cadastro">Criar conta</Link>
      </>
    );
  }
  async function leave() {
    setFailed(false);
    setFailed(!(await signOut(() => void navigate('/'))));
  }

  return (
    <>
      {user.role === 'organizer' && <Link to="/organizador/eventos">Meus eventos</Link>}
      {user.role === 'participant' && <Link to="/meus-ingressos">Meus ingressos</Link>}
      <span> {user.name} </span>
      <button type="button" onClick={() => void leave()}>
        Sair
      </button>
      {failed && <p role="alert">Não foi possível sair. Tente novamente.</p>}
    </>
  );
}

export function Layout() {
  return (
    <>
      <header>
        <nav>
          <Link to="/">Catraca</Link> <AccountMenu />
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}
