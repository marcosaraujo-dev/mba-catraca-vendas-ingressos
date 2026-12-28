import { Route, Routes } from 'react-router';
import { LoginPage } from '../features/auth/LoginPage';
import { SignupPage } from '../features/auth/SignupPage';
import { ManageEventPage } from '../features/events/ManageEventPage';
import { OrganizerEventsPage } from '../features/events/OrganizerEventsPage';
import { ShowcasePage } from '../features/events/ShowcasePage';
import { MyTicketsPage } from '../features/tickets/MyTicketsPage';
import { Layout } from './Layout';
import { RequireRole } from './RequireRole';
import { SessionProvider } from './SessionProvider';

export function App() {
  return (
    <SessionProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<ShowcasePage />} />
          <Route path="cadastro" element={<SignupPage />} />
          <Route path="entrar" element={<LoginPage />} />
          <Route
            path="meus-ingressos"
            element={
              <RequireRole role="participant">
                <MyTicketsPage />
              </RequireRole>
            }
          />
          <Route
            path="organizador/eventos"
            element={
              <RequireRole role="organizer">
                <OrganizerEventsPage />
              </RequireRole>
            }
          />
          <Route
            path="organizador/eventos/:id"
            element={
              <RequireRole role="organizer">
                <ManageEventPage />
              </RequireRole>
            }
          />
          <Route path="*" element={<h1 className="card state">Página não encontrada</h1>} />
        </Route>
      </Routes>
    </SessionProvider>
  );
}
