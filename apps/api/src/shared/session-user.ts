export type Role = 'participant' | 'organizer';

/** Usuário da sessão, disponível em `request.user`. Não carrega dados sensíveis. */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}
