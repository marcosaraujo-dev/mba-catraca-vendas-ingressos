import { buildApp } from './app.js';
import { createDb, runMigrations } from './db/client.js';
import { seed } from './db/seed.js';
import { loadConfig } from './shared/config.js';
import { loggerOptions } from './shared/logger.js';

// Migrations e seed rodam antes de abrir a porta: o healthcheck só passa com o banco pronto.
const config = loadConfig();
const { db, pool } = createDb(config.databaseUrl);
await runMigrations(db);
await seed(db);

const app = await buildApp({ db, webDist: config.webDist, logger: loggerOptions });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().then(() => pool.end());
  });
}

await app.listen({ host: config.host, port: config.port });
