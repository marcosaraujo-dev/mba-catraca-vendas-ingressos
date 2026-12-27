import type { GatewayJob, TicketsRepository } from './tickets.repository.js';

/** Intervalo entre o fim de um ciclo e o começo do próximo. */
const POLL_MS = 500;
/** Menos que o pool (10 conexões), para sobrar conexão para as requisições. */
const PARALLEL_JOBS = 3;

export interface GatewayLog {
  error(context: object, message: string): void;
}

export interface GatewayProcessor {
  /** Um ciclo: resolve os jobs vencidos no instante informado. */
  processDue(now: Date): Promise<void>;
  start(): void;
  /** Espera o ciclo em andamento; depois disto, `start` não faz nada. */
  stop(): Promise<void>;
}

async function settleAll(repository: TicketsRepository, log: GatewayLog, now: Date) {
  const queue: GatewayJob[] = await repository.listDueJobs(now);
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        await repository.settleJob(job, now);
      } catch (error) {
        // O job continua sem `processed_at` e é tentado de novo no ciclo seguinte.
        log.error({ err: error, ticketId: job.ticketId }, 'Falha ao processar a resposta do gateway');
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_JOBS }, worker));
}

export function createGatewayProcessor(repository: TicketsRepository, log: GatewayLog): GatewayProcessor {
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> | undefined;
  let stopped = false;

  const processDue = (now: Date) => settleAll(repository, log, now);

  // O próximo ciclo só é agendado quando este termina: não há ciclos sobrepostos.
  const cycle = () => {
    running = processDue(new Date())
      .catch((error: unknown) => log.error({ err: error }, 'Falha ao ler a fila do gateway'))
      .then(() => {
        if (!stopped) timer = setTimeout(cycle, POLL_MS);
      });
  };

  return {
    processDue,
    start() {
      if (!stopped && !running) cycle();
    },
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await running;
    },
  };
}
