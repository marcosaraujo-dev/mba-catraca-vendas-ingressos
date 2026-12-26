import { Link, Outlet, useNavigate } from 'react-router';
import { useSession } from './session-context';

function AccountMenu() {
  const { loading, user, signOut } = useSession();
  const navigate = useNavigate();

  if (loading) return null;
  if (!user) {
    return (
      <>
        <Link to="/entrar">Entrar</Link> <Link to="/cadastro">Criar conta</Link>
      </>
    );
  }
  return (
    <>
      {user.role === 'organizer' && <Link to="/organizador/eventos">Meus eventos</Link>}
      <span> {user.name} </span>
      <button type="button" onClick={() => void signOut().then(() => navigate('/'))}>
        Sair
      </button>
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
