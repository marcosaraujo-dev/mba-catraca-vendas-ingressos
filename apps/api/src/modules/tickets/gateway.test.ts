import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { tickets } from '../../db/schema.js';
import { createTestApp, type TestApp } from '../../test/helpers.js';
import { salesDriver, type Headers } from '../../test/sales.js';
import { createGatewayProcessor } from './gateway.js';
import { createTicketsRepository, type TicketsRepository } from './tickets.repository.js';

let ctx: TestApp;
let participant: Headers;
const { createEvent, bought, availableSeats, storedJobs, statusOf } = salesDriver(() => ctx);

beforeAll(async () => {
  ctx = await createTestApp();
});
beforeEach(async () => {
  await ctx.reset();
  participant = await ctx.loginAs('participante@catraca.dev');
});
afterAll(() => ctx.close());

const log = { error: vi.fn() };
const processor = (repository: TicketsRepository = createTicketsRepository(ctx.db)) =>
  createGatewayProcessor(repository, log);
const later = (ms: number) => new Date(Date.now() + ms);
const pendingJobs = async () => (await storedJobs()).filter((job) => job.processedAt === null);

describe('processador do gateway', () => {
  it('só processa o que venceu: aprova, recusa e libera a vaga da recusa', async () => {
    const eventId = await createEvent();
    const fast = await bought(eventId, participant, '0001');
    const declined = await bought(eventId, participant, '0002');
    const slow = await bought(eventId, participant, '0003');
    const slowDeclined = await bought(eventId, participant, '0004');
    const statuses = () =>
      Promise.all([fast, declined, slow, slowDeclined].map((purchase) => statusOf(purchase.ticketId)));

    await processor().processDue(later(0));
    expect(await statuses()).toEqual(['pending', 'pending', 'pending', 'pending']);

    await processor().processDue(later(5_000));
    expect(await statuses()).toEqual(['confirmed', 'declined', 'pending', 'pending']);
    expect(await availableSeats(eventId)).toBe(2);

    await processor().processDue(later(25_000));
    expect(await pendingJobs()).toHaveLength(2);

    await processor().processDue(later(40_000));
    expect(await statuses()).toEqual(['confirmed', 'declined', 'confirmed', 'declined']);
    expect(await availableSeats(eventId)).toBe(3);
    expect(await pendingJobs()).toEqual([]);
  });

  it.each(['cancelled', 'refunded'] as const)(
    'não altera ingresso que já está %s, e encerra o job',
    async (status) => {
      const eventId = await createEvent();
      const { ticketId } = await bought(eventId, participant, '0001');
      await ctx.db.update(tickets).set({ status }).where(eq(tickets.id, ticketId));

      await processor().processDue(later(5_000));

      expect(await statusOf(ticketId)).toBe(status);
      expect(await pendingJobs()).toEqual([]);
    },
  );

  it('retoma, em outra instância da aplicação, o job vencido durante a parada', async () => {
    const eventId = await createEvent();
    const { ticketId } = await bought(eventId, participant, '0003');
    const restarted = await createTestApp();

    await createGatewayProcessor(createTicketsRepository(restarted.db), log).processDue(later(60_000));
    await restarted.close();

    expect(await statusOf(ticketId)).toBe('confirmed');
  });

  it('a falha de um job não impede os outros, vai para o log e é tentada de novo', async () => {
    const eventId = await createEvent();
    const broken = await bought(eventId, participant, '0001');
    const fine = await bought(eventId, participant, '0001');
    const real = createTicketsRepository(ctx.db);
    const failure = new Error('falha forçada');
    const failing: TicketsRepository = {
      ...real,
      settleJob: (job, now) =>
        job.ticketId === broken.ticketId ? Promise.reject(failure) : real.settleJob(job, now),
    };
    log.error.mockClear();

    await processor(failing).processDue(later(5_000));

    expect(await statusOf(broken.ticketId)).toBe('pending');
    expect(await statusOf(fine.ticketId)).toBe('confirmed');
    expect(log.error).toHaveBeenCalledWith({ err: failure, ticketId: broken.ticketId }, expect.any(String));

    await processor().processDue(later(5_000));
    expect(await statusOf(broken.ticketId)).toBe('confirmed');
  });

  it('ligado, faz ciclos sem sobreposição; ao parar, espera o ciclo em andamento e não recomeça', async () => {
    let release: () => void = () => undefined;
    const listDueJobs = vi.fn(
      () =>
        new Promise<never[]>((resolve) => {
          release = () => resolve([]);
        }),
    );
    const gateway = processor({ ...createTicketsRepository(ctx.db), listDueJobs });
    let stopped = false;

    gateway.start();
    gateway.start();
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(listDueJobs).toHaveBeenCalledTimes(1);

    const stopping = gateway.stop().then(() => {
      stopped = true;
    });
    await Promise.resolve();
    expect(stopped).toBe(false);
    release();
    await stopping;

    gateway.start();
    expect(listDueJobs).toHaveBeenCalledTimes(1);
  });

  it('continua ciclando depois de uma falha ao ler a fila', async () => {
    const listDueJobs = vi.fn(() => Promise.reject(new Error('banco fora')));
    const gateway = processor({ ...createTicketsRepository(ctx.db), listDueJobs });
    log.error.mockClear();

    gateway.start();
    await vi.waitFor(() => expect(listDueJobs.mock.calls.length).toBeGreaterThan(1), { timeout: 3_000 });
    await gateway.stop();

    expect(log.error).toHaveBeenCalled();
  });
});
