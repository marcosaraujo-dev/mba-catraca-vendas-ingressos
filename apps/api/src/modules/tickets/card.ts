import { randomInt } from 'node:crypto';
import { z } from 'zod';

const CARD_MESSAGE = 'O número do cartão deve ter exatamente 16 dígitos.';

/** Regra do cartão, a mesma para a vitrine e a API de parceiros. O número nunca é gravado. */
export const cardNumberSchema = z.string({ error: CARD_MESSAGE }).regex(/^\d{16}$/, CARD_MESSAGE);

export const purchaseSchema = z.object({ cardNumber: cardNumberSchema });

export interface GatewayOutcome {
  approve: boolean;
  delayMs: number;
}

interface Rule {
  approve: boolean;
  minMs: number;
  maxMs: number;
}

const FAST = { minMs: 2_000, maxMs: 4_000 };
const SLOW = { minMs: 31_000, maxMs: 39_000 };
const DECLINE_FAST: Rule = { approve: false, ...FAST };

const RULES: Partial<Record<string, Rule>> = {
  '0001': { approve: true, ...FAST },
  '0003': { approve: true, ...SLOW },
  '0004': { approve: false, ...SLOW },
};

/** Resposta do gateway simulado, decidida pelos quatro últimos dígitos (R08). */
export function gatewayOutcome(cardNumber: string): GatewayOutcome {
  const { approve, minMs, maxMs } = RULES[cardNumber.slice(-4)] ?? DECLINE_FAST;
  return { approve, delayMs: randomInt(minMs, maxMs + 1) };
}
