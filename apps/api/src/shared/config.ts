import { fileURLToPath } from 'node:url';

export interface Config {
  databaseUrl: string;
  host: string;
  port: number;
  /** Pasta do build da web servida como arquivos estáticos. */
  webDist: string;
  /** Chave exigida pela API de parceiros no cabeçalho `X-Api-Key`. */
  partnerApiKey: string;
}

const DEFAULT_PORT = 8080;
export const DEFAULT_PARTNER_API_KEY = 'catraca-partner-key';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  if (!env.DATABASE_URL) throw new Error('A variável DATABASE_URL é obrigatória.');
  return {
    databaseUrl: env.DATABASE_URL,
    host: env.HOST ?? '0.0.0.0',
    port: Number(env.PORT ?? DEFAULT_PORT),
    // `||`: variável vazia conta como ausente.
    partnerApiKey: env.PARTNER_API_KEY || DEFAULT_PARTNER_API_KEY,
    webDist: env.WEB_DIST ?? fileURLToPath(new URL('../../../web/dist', import.meta.url)),
  };
}
