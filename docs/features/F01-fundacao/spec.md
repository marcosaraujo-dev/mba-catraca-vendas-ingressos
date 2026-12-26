# F01 — Fundação: spec

PRD: seção F01. Base técnica: [`docs/arquitetura.md`](../../arquitetura.md).

## Escopo

Harness (`up`, `down`, `gates`), esqueleto api e web, banco, contas, sessão, papéis, seed, `AGENTS.md`, `CLAUDE.md` e README inicial. Fora: eventos, ingressos, API de parceiros.

## Provê

- Guardas `requireParticipant` e `requireOrganizer`; usuário da sessão na request.
- `Result<T>`, envelope de resposta, cliente HTTP e contexto de sessão na web.
- Migrations automáticas, seed idempotente, gates que as próximas features só alimentam com testes.

## Decisões técnicas

- npm workspaces (`apps/api`, `apps/web`); TypeScript `strict`; ESLint com `max-warnings 0`; Vitest.
- Imagem multi-stage: o build da web é servido pela API como arquivos estáticos, com fallback para `index.html` em rotas fora de `/api`. Rota `/api` desconhecida responde 404 em JSON.
- `npm run up`: `docker compose up -d --build --wait`. O app aplica migrations, roda a seed e só então abre a porta. O healthcheck é `GET /api/health`.
- `npm run down`: `docker compose down --remove-orphans` no projeto do produto e no de gates. O volume do banco é preservado.
- `npm run gates`: `compose.gates.yaml`, projeto `<CATRACA_PROJECT>-gates`, sem portas, banco descartável. Roda lint, typecheck, testes e rastreabilidade; sempre termina com `down -v`, também em falha; propaga o código de saída.
- Raiz: `npm run build` constrói as imagens e `npm test` chama os gates. Nenhum comando exige `npm install` no host, e todos funcionam em Linux, macOS e Windows.
- `npm ci` com `package-lock.json` commitado. Imagens multi-arch com versão fixada.

## Modelo

- `users(id, name, email unique, password_hash, role: participant|organizer, created_at)`; `email` é gravado em minúsculas.
- `sessions(token_hash pk, user_id, expires_at, created_at)`.

## API

| Rota | Comportamento |
|---|---|
| `GET /api/health` | 200 quando o banco responde |
| `POST /api/auth/signup` | `{name,email,password}` cria participante e abre sessão: 201; inválido 422; e-mail repetido 409. O papel nunca vem do cliente |
| `POST /api/auth/login` | `{email,password}`: 200; credenciais erradas 401 sem dizer qual campo |
| `POST /api/auth/logout` | encerra a sessão no servidor |
| `GET /api/auth/me` | usuário da sessão ou 401 |
| `GET /api/organizer/me` | 200 só para `organizer`; 401 sem sessão; 403 participante |

## Web

`/` (vitrine vazia), `/cadastro`, `/entrar`, `/organizador/eventos` (casca protegida). Cabeçalho mostra o usuário e "Sair". Visitante em `/organizador/*` vai para `/entrar`; participante vê "Acesso negado". `/meus-ingressos` é da F03.

## Seed

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.dev` | `catraca123` |
| Organizador B | `organizador.b@catraca.dev` | `catraca123` |
| Participante | `participante@catraca.dev` | `catraca123` |

Insere só o que falta (`on conflict do nothing` por e-mail).

## Rastreabilidade (`scripts/traceability.mjs`)

Lê `docs/PRD.md`, `state.json` e os contratos. Falha se:

1. alguma regra R01–R13 não aparece na coluna Regras de um critério;
2. alguma aresta do grafo Mermaid não tem `XF-<provedora>-<consumidora>`;
3. para feature com status `em_andamento` ou `concluida`: algum `CA` dela, ou `XF` em que ela é consumidora, não aparece no "Mapeamento" do próprio contrato apontando para um item definido nele;
4. um relatório citado no `state.json` não existe.

Quando todas as features estiverem `concluida`, vale para todos os critérios. A lógica tem testes com entradas que devem falhar.
