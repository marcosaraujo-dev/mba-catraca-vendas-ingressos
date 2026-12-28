import { useParams } from 'react-router';
import { ErrorList } from '../../app/ErrorList';
import { useLoad } from '../../app/useLoad';
import { CancellationSection } from './sections/CancellationSection';
import { CheckInSection } from './sections/CheckInSection';
import { DashboardSection } from './sections/DashboardSection';
import { DetailsSection } from './sections/DetailsSection';
import type { OrganizerEvent } from './types';

// 404: inexistente ou alheio; 422: ID com caractere que o servidor recusa.
const NOT_FOUND_STATUSES = [404, 422];

function ManageEvent({ id }: { id: string }) {
  const { result, reload } = useLoad<OrganizerEvent>(`/api/organizer/events/${encodeURIComponent(id)}`);

  if (!result) return <p className="card state">Carregando...</p>;
  if (!result.ok) {
    if (NOT_FOUND_STATUSES.includes(result.status)) return <h1 className="card state">Não encontrado</h1>;
    return <ErrorList errors={result.errors} />;
  }
  const section = { event: result.data, reload };
  return (
    <>
      <h1>{result.data.name}</h1>
      <DetailsSection {...section} />
      <DashboardSection {...section} />
      <CheckInSection {...section} />
      <CancellationSection {...section} />
    </>
  );
}

export function ManageEventPage() {
  const { id = '' } = useParams();
  // A chave descarta o estado ao trocar de evento.
  return <ManageEvent key={id} id={id} />;
}
