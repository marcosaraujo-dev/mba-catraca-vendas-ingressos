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
      <button
        type="button"
        onClick={() => {
          // Sai da rota protegida antes de encerrar a sessão, para a guarda não guardar o destino.
          void navigate('/');
          void signOut();
        }}
      >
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
