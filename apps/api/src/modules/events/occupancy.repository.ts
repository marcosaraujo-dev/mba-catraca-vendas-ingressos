import { and, count, inArray } from 'drizzle-orm';
import type { Db, Tx } from '../../db/client.js';
import { tickets } from '../../db/schema.js';

/**
 * ÚNICO ponto de contagem de vagas ocupadas (R05): ingressos `pending` e `confirmed`, usado
 * pela compra, pela edição de evento e pela vitrine. Evento sem ingresso não aparece no mapa.
 *
 * Para decidir venda ou edição, chame com a transação, depois de `lockEvent`.
 */
export async function countOccupiedSeats(
  executor: Db | Tx,
  eventIds: readonly string[],
): Promise<Map<string, number>> {
  if (eventIds.length === 0) return new Map();
  const rows = await executor
    .select({ eventId: tickets.eventId, occupied: count() })
    .from(tickets)
    .where(and(inArray(tickets.eventId, [...eventIds]), inArray(tickets.status, ['pending', 'confirmed'])))
    .groupBy(tickets.eventId);
  return new Map(rows.map((row) => [row.eventId, row.occupied]));
}
