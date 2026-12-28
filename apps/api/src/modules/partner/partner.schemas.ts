import { z } from 'zod';
import { signupSchema } from '../auth/auth.schemas.js';
import { cardNumberSchema } from '../tickets/card.js';

// A regra de e-mail é a do cadastro. Campos extras são descartados.
export const partnerPurchaseSchema = z.object({
  buyerEmail: signupSchema.shape.email,
  cardNumber: cardNumberSchema,
});

export type PartnerPurchaseInput = z.infer<typeof partnerPurchaseSchema>;
