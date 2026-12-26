import { useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import { SessionContext, type User } from './session-context';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    void api<User>('/api/auth/me').then((result) => {
      setUser(result.ok ? result.data : null);
      setLoading(false);
    });
  }, []);

  const signOut = async () => {
    const result = await api('/api/auth/logout', { method: 'POST' });
    // Se o servidor não encerrou a sessão, a interface não finge que saiu.
    if (result.ok) setUser(null);
  };

  return <SessionContext value={{ loading, user, signIn: setUser, signOut }}>{children}</SessionContext>;
}
