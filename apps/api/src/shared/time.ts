/** `America/Sao_Paulo` não tem horário de verão desde 2019: o deslocamento é fixo. */
export const SAO_PAULO_OFFSET = '-03:00';
const OFFSET_MS = 3 * 60 * 60 * 1000;

/** Ex.: `2026-12-05T21:00:00-03:00`. Formato de data das respostas da API. */
export function toSaoPauloIso(date: Date): string {
  const local = new Date(date.getTime() - OFFSET_MS).toISOString();
  return `${local.slice(0, 19)}${SAO_PAULO_OFFSET}`;
}
