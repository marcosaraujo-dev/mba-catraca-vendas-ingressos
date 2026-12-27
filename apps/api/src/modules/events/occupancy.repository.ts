import { inArray, sql } from 'drizzle-orm';
import type { Db, Tx } from '../../db/client.js';
import { events } from '../../db/schema.js';

/**
 * ÚNICO ponto de contagem de vagas ocupadas (R05), usado pela edição de evento e pela vitrine.
 * Ainda não há ingressos: devolve 0. A F03 troca a consulta por uma contagem agrupada dos
 * ingressos `pending` e `confirmed`, mantendo a assinatura.
 *
 * Para decidir venda ou edição, chame com a transação, depois de `lockEvent`.
 */
export async function countOccupiedSeats(
  executor: Db | Tx,
  eventIds: readonly string[],
): Promise<Map<string, number>> {
  if (eventIds.length === 0) return new Map();
  const rows = await executor
    .select({ eventId: events.id, occupied: sql<number>`0`.mapWith(Number) })
    .from(events)
    .where(inArray(events.id, [...eventIds]));
  return new Map(rows.map((row) => [row.eventId, row.occupied]));
}
