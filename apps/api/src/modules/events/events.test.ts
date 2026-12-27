import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { events } from '../../db/schema.js';
import { createTestApp, type TestApp } from '../../test/helpers.js';
import type { EventDto, OnSaleEventDto } from './events.service.js';

interface Body<T = EventDto> {
  data?: T;
  errors?: { field?: string; code: string; message: string }[];
}

type Headers = Record<string, string>;
type Method = 'GET' | 'POST' | 'PUT';

const BASE = '/api/organizer/events';
const FIELDS = ['capacity', 'name', 'priceCents', 'startsAt', 'venue'];

let ctx: TestApp;
let a: Headers;
let b: Headers;
let participant: Headers;

beforeAll(async () => {
  ctx = await createTestApp();
});
beforeEach(async () => {
  await ctx.reset();
  a = await ctx.loginAs('organizador.a@catraca.dev');
  b = await ctx.loginAs('organizador.b@catraca.dev');
  participant = await ctx.loginAs('participante@catraca.dev');
});
afterAll(() => ctx.close());

const valid = {
  name: 'Jazz no Porão',
  venue: 'Bar do Zé',
  startsAt: '2030-12-05T23:30:00-03:00',
  capacity: 2,
  priceCents: 10000,
};

const call = (method: Method, url: string, headers: Headers = {}, payload?: object) =>
  ctx.app.inject({ method, url, headers, payload });

async function createEvent(overrides: object = {}, headers = a): Promise<EventDto> {
  const response = await call('POST', BASE, headers, { ...valid, ...overrides });
  expect(response.statusCode).toBe(201);
  return response.json<Body>().data as EventDto;
}

const publish = (id: string, headers = a) => call('POST', `${BASE}/${id}/publish`, headers);
const onSale = async () => (await call('GET', '/api/events')).json<Body<OnSaleEventDto[]>>().data;
const stored = () => ctx.db.select().from(events);
const errorFields = (body: Body) => body.errors?.map((error) => error.field).sort();

describe('criação', () => {
  it('nasce rascunho, mesmo que o cliente peça outro status, e fora da vitrine', async () => {
    const created = await createEvent({ status: 'published', name: '  Jazz no Porão  ' });

    expect(created).toMatchObject({ ...valid, status: 'draft' });
    expect(created.id).toMatch(/^evt_/);
    expect(await onSale()).toEqual([]);
  });

  it('devolve a data no fuso de São Paulo, qualquer que seja o enviado', async () => {
    const created = await createEvent({ startsAt: '2030-12-06T02:30:00Z' });

    expect(created.startsAt).toBe('2030-12-05T23:30:00-03:00');
  });

  it.each([
    ['campos ausentes', {}],
    ['vazios e zerados', { name: ' ', venue: '', startsAt: '', capacity: 0, priceCents: 0 }],
    [
      'acima dos limites',
      { name: 'n'.repeat(10000), venue: 'v'.repeat(201), startsAt: '2030-02-31T10:00:00-03:00', capacity: 3e9, priceCents: 1e30 },
    ],
    [
      'tipos e formatos errados',
      { name: 1, venue: null, startsAt: '2030-12-05T23:30:00', capacity: 1.5, priceCents: '100' },
    ],
  ])('responde 422 com um erro por campo: %s', async (_case, payload) => {
    const response = await call('POST', BASE, a, payload);

    expect(response.statusCode).toBe(422);
    expect(errorFields(response.json<Body>())).toEqual(FIELDS);
    expect(await stored()).toEqual([]);
  });

  it.each([
    '2020-01-01T10:00:00-03:00',
    '2030-02-31T10:00:00-03:00',
    '2030-12-05T23:30:00',
    '9999-12-31T23:59:59-23:59',
    '2030-12-05T23:30:00+99:99',
  ])('recusa o início %s', async (startsAt) => {
    const response = await call('POST', BASE, a, { ...valid, startsAt });

    expect(response.statusCode).toBe(422);
    expect(errorFields(response.json<Body>())).toEqual(['startsAt']);
  });

  it('aceita os limites', async () => {
    const limits = { name: 'n'.repeat(200), capacity: 1_000_000, priceCents: 100_000_000 };

    expect(await createEvent(limits)).toMatchObject(limits);
  });
});

describe('publicação e vitrine', () => {
  it('publica um rascunho, que passa a aparecer na vitrine em ordem de data', async () => {
    const later = await createEvent({ startsAt: '2031-01-01T20:00:00-03:00' });
    const sooner = await createEvent();
    await publish(later.id);

    const response = await publish(sooner.id);

    expect(response.statusCode).toBe(200);
    expect(response.json<Body>().data?.status).toBe('published');
    const list = await onSale();
    expect(list?.map((event) => event.id)).toEqual([sooner.id, later.id]);
    expect(list?.[0]).toEqual({
      id: sooner.id,
      name: valid.name,
      venue: valid.venue,
      startsAt: valid.startsAt,
      priceCents: 10000,
      availableSeats: 2,
    });
  });

  it('publicar de novo responde 409 e o evento continua publicado', async () => {
    const { id } = await createEvent();
    await publish(id);

    expect((await publish(id)).statusCode).toBe(409);
    expect(await onSale()).toHaveLength(1);
  });

  it('em duas publicações simultâneas, só uma é aceita', async () => {
    const { id } = await createEvent();

    const statuses = (await Promise.all([publish(id), publish(id)])).map((response) => response.statusCode);

    expect(statuses.sort()).toEqual([200, 409]);
  });

  it('não publica rascunho com data passada', async () => {
    const { id } = await createEvent();
    await ctx.db.update(events).set({ startsAt: new Date(0) });

    expect((await publish(id)).statusCode).toBe(409);
    expect(await onSale()).toEqual([]);
  });

  it('mantém à venda o publicado cuja data passou', async () => {
    const { id } = await createEvent();
    await publish(id);
    await ctx.db.update(events).set({ startsAt: new Date(0) });

    expect(await onSale()).toHaveLength(1);
  });

  it('cancelado sai da vitrine e não é editado nem publicado', async () => {
    const { id } = await createEvent();
    await publish(id);
    await ctx.db.update(events).set({ status: 'cancelled' }).where(eq(events.id, id));

    expect(await onSale()).toEqual([]);
    expect((await call('PUT', `${BASE}/${id}`, a, valid)).statusCode).toBe(409);
    expect((await call('PUT', `${BASE}/${id}`, a, {})).statusCode).toBe(409);
    expect((await publish(id)).statusCode).toBe(409);
  });
});

describe('edição', () => {
  it('altera os dados sem mudar o status', async () => {
    const { id } = await createEvent();
    await publish(id);

    const response = await call('PUT', `${BASE}/${id}`, a, { ...valid, priceCents: 15000, capacity: 3, status: 'draft' });

    expect(response.statusCode).toBe(200);
    expect(await onSale()).toMatchObject([{ priceCents: 15000, availableSeats: 3 }]);
  });

  it('recusa data passada e valores inválidos, mantendo o que havia', async () => {
    const created = await createEvent();
    const past = { ...valid, name: 'Outro', startsAt: '2020-01-01T10:00:00-03:00' };

    const response = await call('PUT', `${BASE}/${created.id}`, a, past);

    expect(response.statusCode).toBe(422);
    expect(errorFields((await call('PUT', `${BASE}/${created.id}`, a, {})).json<Body>())).toEqual(FIELDS);
    expect((await call('GET', `${BASE}/${created.id}`, a)).json<Body>().data).toEqual(created);
  });
});

describe('posse e acesso', () => {
  const routes = (id: string): [Method, string, object?][] => [
    ['GET', `${BASE}/${id}`],
    ['PUT', `${BASE}/${id}`, valid],
    ['PUT', `${BASE}/${id}`, {}],
    ['POST', `${BASE}/${id}/publish`],
  ];

  it('a lista traz só os próprios eventos', async () => {
    const own = await createEvent();
    await createEvent({}, b);

    const response = await call('GET', BASE, a);

    expect(response.json<Body<EventDto[]>>().data).toEqual([own]);
  });

  it('responde o mesmo 404 para alheio, inexistente e malformado, sem alterar o evento', async () => {
    const created = await createEvent();
    const ids = [created.id, 'evt_inexistente', "abc'", 'x'.repeat(500)];
    const headers = [b, a, a, a];

    for (const [index, id] of ids.entries()) {
      for (const [method, url, payload] of routes(encodeURIComponent(id))) {
        const response = await call(method, url, headers[index], payload);

        expect(response.statusCode).toBe(404);
        expect(response.json<Body>().errors).toEqual([{ code: 'NOT_FOUND', message: 'Recurso não encontrado.' }]);
        expect(response.body).not.toContain(valid.name);
      }
    }
    expect((await call('GET', `${BASE}/${created.id}`, a)).json<Body>().data).toEqual(created);
  });

  it('responde o mesmo 404 a ID com codificação quebrada', async () => {
    for (const [method, url, payload] of routes('%ZZ')) {
      const response = await call(method, url, a, payload);

      expect(response.statusCode).toBe(404);
      expect(response.json<Body>().errors).toEqual([{ code: 'NOT_FOUND', message: 'Recurso não encontrado.' }]);
    }
  });

  it('responde 422 a ID com byte NUL', async () => {
    expect((await call('GET', `${BASE}/%00`, a)).statusCode).toBe(422);
  });

  it('responde 403 ao participante e 401 sem sessão, sem dados', async () => {
    const { id } = await createEvent();
    const all: [Method, string, object?][] = [['GET', BASE], ['POST', BASE, valid], ...routes(id)];

    for (const [method, url, payload] of all) {
      for (const [headers, status] of [[participant, 403], [{}, 401]] as const) {
        const response = await call(method, url, headers, payload);

        expect(response.statusCode).toBe(status);
        expect(response.json<Body>().data).toBeUndefined();
      }
    }
    expect(await stored()).toHaveLength(1);
  });
});
