import fastifyCookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { existsSync } from 'node:fs';
import type { Db } from './db/client.js';
import { SESSION_COOKIE } from './modules/auth/auth.routes.js';
import { createServices, modules } from './modules/index.js';
import { DEFAULT_PARTNER_API_KEY } from './shared/config.js';
import { handleError, NOT_FOUND_ERROR, sendErrors } from './shared/errors.js';
import { hasNul, rejectNulBytes } from './shared/input-guard.js';

export interface AppOptions {
  db: Db;
  webDist?: string;
  /** Chave da API de parceiros; sem ela (ou vazia), vale a padrão. */
  partnerApiKey?: string;
  logger?: FastifyServerOptions['logger'];
}

// O padrão (100) responde 414 fora do contrato; o Node já limita a URL a 16 KiB.
const MAX_PARAM_LENGTH = 16 * 1024;

/** Decodifica como o roteador: `/%61pi/...` também é API. */
function decodedPath(url: string): string {
  const [path = ''] = url.split('?');
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

const isApiUrl = (url: string) => /^\/api(\/|$)/.test(decodedPath(url));

/** Erros anteriores ao roteamento: URL mal codificada responde o mesmo 404, no envelope. */
const frameworkErrors: NonNullable<FastifyServerOptions['frameworkErrors']> = (error, request, reply) => {
  if (error.code === 'FST_ERR_BAD_URL') void sendErrors(reply, 404, [NOT_FOUND_ERROR]);
  else void handleError(error, request, reply);
};

/** Corpo JSON vazio é tratado como ausente, para a validação listar todos os campos. */
function acceptEmptyJson(app: FastifyInstance) {
  const parseJson = app.getDefaultJsonParser('error', 'error');
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (request, body: string, done) => {
    if (body.length === 0) done(null, undefined);
    else void parseJson(request, body, done);
  });
}

/** Serve o build da web, com fallback para `index.html` fora de `/api`. */
async function registerWeb(app: FastifyInstance, webDist: string | undefined) {
  const hasWeb = webDist !== undefined && existsSync(webDist);
  if (hasWeb) await app.register(fastifyStatic, { root: webDist });

  app.setNotFoundHandler((request, reply) => {
    if (hasWeb && request.method === 'GET' && !isApiUrl(request.url)) return reply.sendFile('index.html');
    return sendErrors(reply, 404, [NOT_FOUND_ERROR]);
  });
}

export async function buildApp(options: AppOptions): Promise<FastifyInstance> {
  const { db, webDist, partnerApiKey, logger = false } = options;
  const routerOptions = { maxParamLength: MAX_PARAM_LENGTH };
  const app = Fastify({ logger, routerOptions, frameworkErrors });
  const services = createServices(db);

  app.setErrorHandler(handleError);
  app.decorate('partnerApiKey', partnerApiKey || DEFAULT_PARTNER_API_KEY);
  acceptEmptyJson(app);
  await app.register(fastifyCookie);

  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token && isApiUrl(request.url)) request.user = await services.auth.authenticate(token);
  });

  app.addHook('preValidation', async (request, reply) => {
    // Endereço de tela com byte NUL entrega a aplicação, que mostra "Não encontrado".
    const isPage = request.method === 'GET' && !isApiUrl(request.url);
    if (isPage && reply.sendFile && (hasNul(request.params) || hasNul(request.query))) {
      return reply.sendFile('index.html');
    }
    return rejectNulBytes(request);
  });

  for (const register of modules) {
    await app.register((scope, _options, done) => {
      register(scope, services);
      done();
    });
  }
  await registerWeb(app, webDist);
  return app;
}
