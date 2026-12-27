// As datas chegam da API já em `America/Sao_Paulo`: são lidas do próprio texto,
// sem passar pelo fuso do navegador.

/** `100`, `100,00` ou `1.234,50`. */
const PRICE = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 });

/** Ex.: `R$ 100,00`, com espaço comum (o `Intl` devolve um espaço inquebrável). */
export const formatMoney = (cents: number) => currency.format(cents / 100).replace(/\s/g, ' ');

export const priceInputValue = (cents: number) => decimal.format(cents / 100);

/** Preço em reais para centavos, só com aritmética inteira; `null` quando não é um preço. */
export function parsePrice(text: string): number | null {
  const match = PRICE.exec(text.trim());
  if (!match) return null;
  const [, reais = '', cents = ''] = match;
  return Number(reais.replaceAll('.', '')) * 100 + Number(cents.padEnd(2, '0'));
}

export const dateInputValue = (startsAt: string) => startsAt.slice(0, 10);
export const timeInputValue = (startsAt: string) => startsAt.slice(11, 16);

/** Ex.: `05/12/2030 às 23:30`. */
export function formatDateTime(startsAt: string): string {
  const [year, month, day] = dateInputValue(startsAt).split('-');
  return `${day}/${month}/${year} às ${timeInputValue(startsAt)}`;
}

/** Junta os campos de data e hora; vazio quando falta um deles, e a API recusa. */
export const toStartsAt = (date: string, time: string) => (date && time ? `${date}T${time}:00-03:00` : '');
