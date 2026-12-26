import { createContext, useContext } from 'react';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'participant' | 'organizer';
}

export interface Session {
  /** `true` até a primeira resposta de `/api/auth/me`. */
  loading: boolean;
  user: User | null;
  signIn: (user: User) => void;
  /** Só quando o servidor encerra a sessão chama `leave` e limpa o usuário. Devolve se saiu. */
  signOut: (leave: () => void) => Promise<boolean>;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession precisa do SessionProvider.');
  return session;
}
