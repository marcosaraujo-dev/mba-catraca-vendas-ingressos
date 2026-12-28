import { useRef, useState } from 'react';
import { api, type ApiError } from '../../../app/api';
import { ErrorList } from '../../../app/ErrorList';
import type { SectionProps } from './section-props';

function useCancellation({ event, reload }: SectionProps) {
  const [confirming, setConfirming] = useState(false);
  const [errors, setErrors] = useState<ApiError[]>([]);
  const [busy, setBusy] = useState(false);
  // Vale antes da próxima renderização, quando o botão ainda não está desabilitado.
  const sending = useRef(false);

  function choose(next: boolean) {
    setErrors([]);
    setConfirming(next);
  }

  async function confirm() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setErrors([]);
    const url = `/api/organizer/events/${encodeURIComponent(event.id)}/cancel`;
    const response = await api(url, { method: 'POST' });
    if (!response.ok) setErrors(response.errors);
    // No 409 o evento mudou em outro lugar: recarrega e a mensagem continua na seção.
    if (response.ok || response.status === 409) {
      // Só libera depois de recarregar, para um segundo clique não enviar outra requisição.
      await reload();
      setConfirming(false);
    }
    sending.current = false;
    setBusy(false);
  }

  return { confirming, errors, busy, choose, confirm };
}

/** Cancelamento do evento publicado, em dois passos. */
export function CancellationSection(props: SectionProps) {
  const { confirming, errors, busy, choose, confirm } = useCancellation(props);
  const published = props.event.status === 'published';

  return (
    <section data-slot="cancellation">
      {published && <h2>Cancelamento</h2>}
      <ErrorList errors={errors} />
      {published && !confirming && (
        <button key="ask" type="button" onClick={() => choose(true)}>
          Cancelar evento
        </button>
      )}
      {published && confirming && (
        <div key="confirm">
          <p>
            O cancelamento é irreversível: os ingressos confirmados são estornados e os pendentes são cancelados.
          </p>
          <button type="button" disabled={busy} onClick={() => choose(false)}>
            Voltar
          </button>{' '}
          <button type="button" disabled={busy} onClick={() => void confirm()}>
            Confirmar cancelamento
          </button>
        </div>
      )}
    </section>
  );
}
