import { buildApp } from './app.js';
import { createDb, runMigrations } from './db/client.js';
import { seed } from './db/seed.js';
import { createGatewayProcessor } from './modules/tickets/gateway.js';
import { createTicketsRepository } from './modules/tickets/tickets.repository.js';
import { loadConfig } from './shared/config.js';
import { loggerOptions } from './shared/logger.js';
import { sanitizeError } from './shared/safe-error.js';

// Migrations e seed rodam antes de abrir a porta: o healthcheck só passa com o banco pronto.
const config = loadConfig();
const { db, pool } = createDb(config.databaseUrl);
try {
  await runMigrations(db);
  await seed(db);
} catch (error) {
  // Sem isto, o Node imprimiria o erro inteiro, com os parâmetros da query.
  console.error('Falha ao preparar o banco:', sanitizeError(error));
  process.exit(1);
}

const { webDist, partnerApiKey } = config;
const app = await buildApp({ db, webDist, partnerApiKey, logger: loggerOptions });

const gateway = createGatewayProcessor(createTicketsRepository(db), app.log);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    // O ciclo do gateway em andamento termina antes de o pool ser encerrado.
    void Promise.all([gateway.stop(), app.close()]).then(() => pool.end());
  });
}

await app.listen({ host: config.host, port: config.port });
// Só com a aplicação pronta; jobs vencidos durante a parada saem no primeiro ciclo.
gateway.start();
