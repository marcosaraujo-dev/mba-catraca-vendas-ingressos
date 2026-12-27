import { asc, eq } from 'drizzle-orm';
import { gatewayJobs, tickets } from '../db/schema.js';
import type { EventDto } from '../modules/events/events.service.js';
import type { PurchaseDto } from '../modules/tickets/tickets.service.js';
import type { TestApp } from './helpers.js';

export type Headers = Record<string, string>;

export interface Body<T> {
  data?: T;
  errors?: { field?: string; code: string; message: string }[];
}

/** Cartão de teste com o final informado. */
export const card = (ending: string) => `400000000000${ending}`;

export const eventPayload = {
  name: 'Jazz no Porão',
  venue: 'Bar do Zé',
  startsAt: '2030-12-05T23:30:00-03:00',
  capacity: 5,
  priceCents: 10000,
};

/** Atalhos de compra usados pelos testes de integração. */
export function salesDriver(ctx: () => TestApp) {
  const organizer = () => ctx().loginAs('organizador.a@catraca.dev');

  async function createEvent(overrides: object = {}, publish = true): Promise<string> {
    const headers = await organizer();
    const url = '/api/organizer/events';
    const payload = { ...eventPayload, ...overrides };
    const created = await ctx().app.inject({ method: 'POST', url, headers, payload });
    const { id } = created.json<{ data: EventDto }>().data;
    if (publish) await ctx().app.inject({ method: 'POST', url: `${url}/${id}/publish`, headers });
    return id;
  }

  const buy = (eventId: string, headers: Headers, payload: object = { cardNumber: card('0001') }) =>
    ctx().app.inject({ method: 'POST', url: `/api/events/${eventId}/purchases`, headers, payload });

  async function bought(eventId: string, headers: Headers, ending = '0001'): Promise<PurchaseDto> {
    const response = await buy(eventId, headers, { cardNumber: card(ending) });
    if (response.statusCode !== 201) throw new Error(`Compra falhou: ${response.body}`);
    return response.json<{ data: PurchaseDto }>().data;
  }

  async function availableSeats(eventId: string): Promise<number | undefined> {
    const response = await ctx().app.inject({ method: 'GET', url: '/api/events' });
    const list = response.json<{ data: { id: string; availableSeats: number }[] }>().data;
    return list.find((event) => event.id === eventId)?.availableSeats;
  }

  const storedTickets = () => ctx().db.select().from(tickets).orderBy(asc(tickets.createdAt));
  const storedJobs = () => ctx().db.select().from(gatewayJobs);

  async function statusOf(ticketId: string) {
    const [row] = await ctx().db.select().from(tickets).where(eq(tickets.id, ticketId));
    return row?.status;
  }

  return { createEvent, buy, bought, availableSeats, storedTickets, storedJobs, statusOf };
}
