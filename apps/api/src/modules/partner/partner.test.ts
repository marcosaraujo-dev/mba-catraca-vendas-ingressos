import { eq } from 'drizzle-orm';
import { Writable } from 'node:stream';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { events, tickets } from '../../db/schema.js';
import { DEFAULT_PARTNER_API_KEY, loadConfig } from '../../shared/config.js';
import { loggerOptions } from '../../shared/logger.js';
import { createTestApp, type TestApp } from '../../test/helpers.js';
import { card, eventPayload, salesDriver, type Headers } from '../../test/sales.js';
import { createTicketsRepository } from '../tickets/tickets.repository.js';

const KEY = DEFAULT_PARTNER_API_KEY;
const AUTH = { 'x-api-key': KEY };
const JSON_AUTH = { ...AUTH, 'content-type': 'application/json' };
const NUL = String.fromCharCode(0);
const NUL_ID = 'a%00b';
const LONG_ID = 'x'.repeat(500);
const CAPACITY = 5;
const BURST = 30;
const ROUNDS = 5;

const lines: string[] = [];
const stream = new Writable({
  write(chunk: Buffer, _encoding, done) {
    lines.push(chunk.toString());
    done();
  },
});

let ctx: TestApp;
const { createEvent, buy, storedTickets, storedJobs, availableSeats } = salesDriver(() => ctx);

beforeAll(async () => {
  ctx = await createTestApp({ logger: { ...loggerOptions, level: 'info', stream } });
});
beforeEach(async () => {
  await ctx.reset();
  lines.length = 0;
});
afterAll(() => ctx.close());

interface Purchase {
  ticketId: string;
  code: string;
  status: string;
}

const get = (url: string, headers: Headers = AUTH) => ctx.app.inject({ method: 'GET', url, headers });
const listEvents = () => get('/api/partner/events');
const getTicket = (id: string) => get(`/api/partner/tickets/${id}`);
const validBody = { buyerEmail: 'ana@example.com', cardNumber: card('0001') };
const purchaseUrl = (eventId: string) => `/api/partner/events/${eventId}/purchases`;
const purchase = (eventId: string, payload: string | object = validBody, headers: Headers = JSON_AUTH) =>
  ctx.app.inject({ method: 'POST', url: purchaseUrl(eventId), headers, payload });

async function purchased(eventId: string, payload: object = validBody): Promise<Purchase> {
  const response = await purchase(eventId, payload);
  if (response.statusCode !== 202) throw new Error(`Compra falhou: ${response.body}`);
  return response.json<Purchase>();
}

const setEventStatus = (id: string, status: 'cancelled') =>
  ctx.db.update(events).set({ status }).where(eq(events.id, id));

const routes = [
  ['GET', '/api/partner/events'],
  ['POST', purchaseUrl('evt_inexistente')],
  ['GET', '/api/partner/tickets/tkt_inexistente'],
  ['POST', purchaseUrl(NUL_ID)],
  ['GET', `/api/partner/tickets/${NUL_ID}`],
] as const;

describe('chave de parceiro', () => {
  it.each([
    ['ausente', {}],
    ['vazia', { 'x-api-key': '' }],
    ['errada', { 'x-api-key': 'outra-chave' }],
    ['prefixo da correta', { 'x-api-key': KEY.slice(0, -1) }],
  ])('responde 401 com chave %s, antes de qualquer outra validação', async (_case, headers) => {
    const bodies = [
      { 'content-type': 'application/json', payload: '{quebrado' },
      { 'content-type': 'text/plain', payload: 'texto' },
    ];
    for (const [method, url] of routes) {
      for (const { payload, ...contentType } of bodies) {
        const response = await ctx.app.inject({ method, url, headers: { ...headers, ...contentType }, payload });

        expect(response.statusCode).toBe(401);
        expect(response.json()).toEqual({ error: 'unauthorized' });
      }
    }
    expect(await storedTickets()).toEqual([]);
  });

  it('aceita só a chave configurada, e a vazia cai na padrão', async () => {
    const custom = await createTestApp({ partnerApiKey: 'chave-do-ambiente' });
    const fallback = await createTestApp({ partnerApiKey: '' });
    const status = async ({ app }: TestApp, key: string) =>
      (await app.inject({ method: 'GET', url: '/api/partner/events', headers: { 'x-api-key': key } })).statusCode;

    expect(await status(custom, 'chave-do-ambiente')).toBe(200);
    expect(await status(custom, KEY)).toBe(401);
    expect(await status(fallback, KEY)).toBe(200);
    await custom.close();
    await fallback.close();

    const env = { DATABASE_URL: 'postgres://x' };
    expect(loadConfig(env).partnerApiKey).toBe(KEY);
    expect(loadConfig({ ...env, PARTNER_API_KEY: '' }).partnerApiKey).toBe(KEY);
    expect(loadConfig({ ...env, PARTNER_API_KEY: 'outra' }).partnerApiKey).toBe('outra');
  });
});

describe('listagem', () => {
  it('devolve só os eventos à venda, com exatamente os campos do contrato', async () => {
    const eventId = await createEvent();
    await createEvent({ name: 'Rascunho' }, false);
    await setEventStatus(await createEvent({ name: 'Cancelado' }), 'cancelled');

    const response = await listEvents();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      {
        id: eventId,
        name: eventPayload.name,
        startsAt: eventPayload.startsAt,
        priceCents: eventPayload.priceCents,
        availableSeats: eventPayload.capacity,
      },
    ]);
  });

  it('desconta pendentes e confirmados; a recusa devolve a vaga', async () => {
    const eventId = await createEvent();
    const seats = async () => (await listEvents()).json<{ availableSeats: number }[]>()[0]?.availableSeats;
    const approved = await purchased(eventId);
    const declined = await purchased(eventId, { ...validBody, cardNumber: card('0002') });
    expect(await seats()).toBe(CAPACITY - 2);

    const repository = createTicketsRepository(ctx.db);
    for (const job of await repository.listDueJobs(new Date(Date.now() + 60_000))) {
      await repository.settleJob(job, new Date());
    }

    expect(await seats()).toBe(CAPACITY - 1);
    expect((await getTicket(approved.ticketId)).json()).toMatchObject({ status: 'confirmed' });
    expect((await getTicket(declined.ticketId)).json()).toMatchObject({ status: 'declined' });
  });
});

describe('compra de parceiro', () => {
  it('responde 202 pendente, sem conta e com o e-mail em minúsculas', async () => {
    const eventId = await createEvent();
    const started = Date.now();

    const response = await purchase(eventId, { ...validBody, buyerEmail: 'Ana@Example.COM', userId: 'usr_x' });

    expect(Date.now() - started).toBeLessThan(1000);
    expect(response.statusCode).toBe(202);
    const [ticket] = await storedTickets();
    expect(response.json()).toEqual({ ticketId: ticket?.id, code: ticket?.code, status: 'pending' });
    expect(ticket).toMatchObject({ buyerUserId: null, buyerEmail: 'ana@example.com' });
    expect(await storedJobs()).toHaveLength(1);
    expect(lines.join('')).toContain('Compra de parceiro registrada');
  });

  const invalidBodies: [string, string, string?][] = [
    ['sem e-mail', JSON.stringify({ cardNumber: card('0001') })],
    ['sem cartão', JSON.stringify({ buyerEmail: 'ana@example.com' })],
    ['e-mail mal formado', JSON.stringify({ ...validBody, buyerEmail: 'ana' })],
    ['e-mail longo demais', JSON.stringify({ ...validBody, buyerEmail: `${'a'.repeat(250)}@x.dev` })],
    ['e-mail numérico', JSON.stringify({ ...validBody, buyerEmail: 1 })],
    ['cartão com 15 dígitos', JSON.stringify({ ...validBody, cardNumber: '4'.repeat(15) })],
    ['cartão com 17 dígitos', JSON.stringify({ ...validBody, cardNumber: '4'.repeat(17) })],
    ['cartão com letras', JSON.stringify({ ...validBody, cardNumber: '400000000000000a' })],
    ['cartão numérico', JSON.stringify({ ...validBody, cardNumber: 4000000000000001 })],
    ['lista', '[]'],
    ['nulo', 'null'],
    ['corpo vazio', ''],
    ['JSON quebrado', '{quebrado'],
    ['NUL no e-mail', JSON.stringify({ ...validBody, buyerEmail: `a${NUL}@x.dev` })],
    ['NUL em campo extra', JSON.stringify({ ...validBody, extra: NUL })],
    ['text/plain', JSON.stringify(validBody), 'text/plain'],
    ['XML', '<compra/>', 'application/xml'],
    ['corpo de 2 MB', JSON.stringify({ ...validBody, extra: 'x'.repeat(2 * 1024 * 1024) })],
  ];

  // Corpo inválido vem antes do 404 e do 409, mesmo com ID ruim.
  it.each(invalidBodies)('responde 422 com %s, em qualquer evento', async (_case, payload, type) => {
    const headers = { ...AUTH, 'content-type': type ?? 'application/json' };
    const available = await createEvent();
    const soldOut = await createEvent({ capacity: 1 });
    await purchased(soldOut);

    for (const eventId of [available, soldOut, 'evt_inexistente', NUL_ID]) {
      const response = await purchase(eventId, payload, headers);

      expect(response.statusCode).toBe(422);
      expect(response.json()).toEqual({ error: 'invalid_request' });
    }
    expect(await storedTickets()).toHaveLength(1);
  });

  it('responde 422 sem corpo e sem Content-Type, e com NUL na consulta', async () => {
    const eventId = await createEvent();
    const url = purchaseUrl(eventId);

    for (const request of [{ url }, { url: `${url}?q=%00`, payload: validBody }]) {
      const response = await ctx.app.inject({ method: 'POST', headers: AUTH, ...request });

      expect(response.statusCode).toBe(422);
      expect(response.json()).toEqual({ error: 'invalid_request' });
    }
    expect(await storedTickets()).toEqual([]);
  });

  it('responde 404 para evento fora de venda ou ID malformado', async () => {
    const draft = await createEvent({}, false);
    const cancelled = await createEvent();
    await setEventStatus(cancelled, 'cancelled');

    for (const id of [draft, cancelled, 'evt_inexistente', NUL_ID, LONG_ID, '']) {
      const response = await purchase(id);

      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ error: 'event_not_available' });
    }
    expect(await storedTickets()).toEqual([]);
  });

  it('responde 409 sem vaga, e a vitrine vê o evento esgotado', async () => {
    const eventId = await createEvent({ capacity: 1 });
    await purchased(eventId);

    const response = await purchase(eventId);

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: 'sold_out' });
    expect(await availableSeats(eventId)).toBe(0);
  });

  it('não grava nem registra em log o cartão e a chave', async () => {
    const eventId = await createEvent();
    const number = '4929123412340001';

    await purchased(eventId, { ...validBody, cardNumber: number });
    await purchase(eventId, { ...validBody, cardNumber: `${number}9` });
    await purchase(eventId, `{"cardNumber":"${number}"`);

    expect(lines.join('')).not.toContain(number);
    expect(lines.join('')).not.toContain(KEY);
    expect(JSON.stringify([await storedTickets(), await storedJobs()])).not.toContain(number);
  });

  const countByStatus = (statuses: number[], status: number) => statuses.filter((item) => item === status).length;

  const occupying = async (eventId: string) =>
    (await storedTickets()).filter((ticket) => ticket.eventId === eventId && ticket.status === 'pending');

  it(
    `com ${BURST} compras simultâneas em lotação ${CAPACITY}, aceita exatamente ${CAPACITY}, em ${ROUNDS} eventos`,
    { timeout: 60_000 },
    async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const eventId = await createEvent({ capacity: CAPACITY });

        const responses = await Promise.all(Array.from({ length: BURST }, () => purchase(eventId)));

        const statuses = responses.map((response) => response.statusCode);
        expect(countByStatus(statuses, 202)).toBe(CAPACITY);
        expect(countByStatus(statuses, 409)).toBe(BURST - CAPACITY);
        expect(await occupying(eventId)).toHaveLength(CAPACITY);
      }
    },
  );

  it('em rajada mista de vitrine e API, a lotação vale para os dois canais', { timeout: 60_000 }, async () => {
    const participant = await ctx.loginAs('participante@catraca.dev');
    for (let round = 0; round < 3; round += 1) {
      const eventId = await createEvent({ capacity: CAPACITY });

      const responses = await Promise.all(
        Array.from({ length: BURST }, (_, i) => (i % 2 === 0 ? buy(eventId, participant) : purchase(eventId))),
      );

      const statuses = responses.map((response) => response.statusCode);
      expect(countByStatus(statuses, 201) + countByStatus(statuses, 202)).toBe(CAPACITY);
      expect(countByStatus(statuses, 409)).toBe(BURST - CAPACITY);
      expect(await occupying(eventId)).toHaveLength(CAPACITY);
    }
  });
});

describe('consulta de ingresso', () => {
  it('devolve o ingresso comprado pela vitrine, com exatamente os campos do contrato', async () => {
    const eventId = await createEvent();
    const participant = await ctx.loginAs('participante@catraca.dev');
    await buy(eventId, participant);
    const [ticket] = await storedTickets();

    const response = await getTicket(ticket?.id ?? '');

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ticketId: ticket?.id,
      code: ticket?.code,
      eventId,
      status: 'pending',
      checkedIn: false,
    });
  });

  it('reflete o status e o check-in gravados', async () => {
    const eventId = await createEvent();
    const { ticketId } = await purchased(eventId);
    const change = (values: Partial<typeof tickets.$inferInsert>) =>
      ctx.db.update(tickets).set(values).where(eq(tickets.id, ticketId));

    for (const status of ['refunded', 'cancelled'] as const) {
      await change({ status });
      expect((await getTicket(ticketId)).json()).toMatchObject({ status, checkedIn: false });
    }
    await change({ status: 'confirmed', checkedInAt: new Date() });
    expect((await getTicket(ticketId)).json()).toMatchObject({ status: 'confirmed', checkedIn: true });
  });

  it('responde 404 para ID inexistente ou malformado', async () => {
    for (const id of ['tkt_inexistente', 'qualquer%20coisa', NUL_ID, LONG_ID, '']) {
      const response = await getTicket(id);

      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ error: 'ticket_not_found' });
    }
  });
});

describe('falha inesperada', () => {
  it('responde 500 sem detalhes e registra o erro na chave err', async () => {
    const eventId = await createEvent();
    // Sem a tabela de jobs, a compra falha no banco de verdade.
    await ctx.db.execute('alter table gateway_jobs rename to gateway_jobs_fora');
    try {
      const response = await purchase(eventId);

      expect(response.statusCode).toBe(500);
      expect(response.json()).toEqual({ error: 'internal_error' });
      const logged = lines.map((line) => JSON.parse(line) as { msg?: string; err?: { type?: string } });
      expect(logged.find((line) => line.msg === 'Erro não tratado na API de parceiros')?.err).toBeDefined();
      expect(lines.join('')).not.toContain('ana@example.com');
    } finally {
      await ctx.db.execute('alter table gateway_jobs_fora rename to gateway_jobs');
    }
  });
});
