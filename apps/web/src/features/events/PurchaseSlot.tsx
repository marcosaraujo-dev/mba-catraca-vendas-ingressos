import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, type ApiError } from '../../app/api';
import { ErrorList } from '../../app/ErrorList';
import { useSession } from '../../app/session-context';
import type { ShowcaseEvent } from './types';

export interface PurchaseSlotProps {
  event: ShowcaseEvent;
  /** Recarrega a vitrine, para atualizar `availableSeats`. */
  reload: () => Promise<void>;
  /** Aviso da página: sobrevive à saída do evento da vitrine. Vazio para limpar. */
  onNotice: (message: string) => void;
}

function usePurchase({ event, reload, onNotice }: PurchaseSlotProps) {
  const [cardNumber, setCardNumber] = useState('');
  const [errors, setErrors] = useState<ApiError[]>([]);
  const [busy, setBusy] = useState(false);
  const [purchased, setPurchased] = useState(false);

  async function submit(form: FormEvent) {
    form.preventDefault();
    setBusy(true);
    setErrors([]);
    setPurchased(false);
    onNotice('');
    const url = `/api/events/${encodeURIComponent(event.id)}/purchases`;
    const response = await api(url, { method: 'POST', body: { cardNumber } });
    if (response.ok) {
      setPurchased(true);
      setCardNumber('');
    } else {
      setErrors(response.errors);
    }
    // No 404 o evento saiu de venda depois que a página foi aberta.
    const gone = !response.ok && response.status === 404;
    if (gone) onNotice(`O evento "${event.name}" não está mais à venda.`);
    // No 409 ou no 404 a página estava desatualizada: recarrega para mostrar a vitrine atual.
    if (response.ok || response.status === 409 || gone) await reload();
    setBusy(false);
  }

  return { cardNumber, setCardNumber, errors, busy, purchased, submit };
}

/** Compra de um ingresso por um participante. */
function PurchaseForm({ purchase, titleId }: { purchase: ReturnType<typeof usePurchase>; titleId: string }) {
  const id = useId();
  return (
    <>
      <ErrorList errors={purchase.errors} />
      <form className="form form--inline" noValidate onSubmit={(form) => void purchase.submit(form)}>
        <div className="field">
          <label htmlFor={id}>Número do cartão</label>
          <input
          className="input"
          aria-describedby={titleId}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="cc-number"
          value={purchase.cardNumber}
          onChange={(change) => purchase.setCardNumber(change.target.value)}
        />
        </div>
        <button
          type="submit"
          className="btn btn--primary"
          aria-describedby={titleId}
          disabled={purchase.busy}
          aria-busy={purchase.busy}
        >
          Comprar
        </button>
      </form>
    </>
  );
}

/** Espaço da compra em cada evento da vitrine. */
export function PurchaseSlot(props: PurchaseSlotProps) {
  const { loading, user } = useSession();
  const purchase = usePurchase(props);
  const { event } = props;

  function action() {
    if (event.availableSeats === 0) return <p className="sold-out">Ingressos esgotados</p>;
    if (loading) return null;
    if (!user) return <Link to="/entrar" className="btn btn--primary">Entrar para comprar</Link>;
    return user.role === 'participant' ? <PurchaseForm purchase={purchase} titleId={`titulo-${event.id}`} /> : null;
  }

  return (
    <div className="purchase" data-slot="purchase" data-event-id={event.id}>
      {purchase.purchased && user?.role === 'participant' && (
        <p role="status" className="alert alert--success">
          Compra registrada. Acompanhe em <Link to="/meus-ingressos">Meus ingressos</Link>.
        </p>
      )}
      {action()}
    </div>
  );
}
