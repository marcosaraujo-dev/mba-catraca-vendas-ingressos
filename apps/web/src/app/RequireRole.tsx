import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useSession, type User } from './session-context';

/** Protege uma rota: visitante vai para o login; papel errado vê "Acesso negado". */
export function RequireRole({ role, children }: { role: User['role']; children: ReactNode }) {
  const { loading, user } = useSession();
  const location = useLocation();

  if (loading) return <p className="card state">Carregando...</p>;
  if (!user) return <Navigate to="/entrar" replace state={{ from: location.pathname }} />;
  if (user.role !== role) return <h1 className="card state">Acesso negado</h1>;
  return children;
}
