# AGENTS.md — Catraca

Venda de ingressos para eventos pequenos. TypeScript: Fastify, Drizzle e PostgreSQL na API; React e Vite na web.

## Comandos

No host só são necessários Docker (Compose v2), Git e Node.js LTS. **Não rode `npm install` no host.**

| Ação | Comando |
|---|---|
| Subir o produto (`http://localhost:8080`) | `npm run up` |
| Derrubar (preserva o banco) | `npm run down` |
| Gates: lint, tipos, testes e rastreabilidade | `npm run gates` (ou `npm test`) |
| Construir as imagens | `npm run build` |

`CATRACA_PROJECT` (padrão `catraca`) e `CATRACA_PORT` (padrão `8080`) trocam o projeto Compose e a porta.

Os scripts `check:*` do `package.json` são os passos executados **dentro** do container dos gates.

### Dependências e migrations (dentro de container)

No Git Bash, prefixe com `MSYS_NO_PATHCONV=1` e troque `${PWD}` por `$(pwd -W)`.

```sh
# Atualizar o package-lock.json depois de editar um package.json
docker run --rm -v "${PWD}:/app" -w /app node:24.24.0-slim npm install --package-lock-only

# Gerar a migration depois de editar apps/api/src/db/schema.ts
docker compose -f compose.gates.yaml run --rm --build --no-deps -v "${PWD}/apps/api/src/db:/app/apps/api/src/db" gates npm run db:generate -w apps/api
```

No Linux, acrescente `--user "$(id -u):$(id -g)"` para os arquivos gerados não ficarem como `root`.

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| Brief | `desafio/desafio.md` |
| PRD (features, waves, critérios) | `docs/PRD.md` |
| Arquitetura compartilhada | `docs/arquitetura.md` |
| Spec, plano e contrato por feature | `docs/features/<feature>/` |
| Prompt do avaliador | `docs/avaliacao/` |
| Relatórios de avaliação | `docs/features/<feature>/avaliacoes/` |
| Estado do projeto | `state.json` |
| API | `apps/api/src/` |
| Web | `apps/web/src/` |
| Scripts de ambiente e rastreabilidade | `scripts/` |

## Como trabalhar

1. Ler `docs/arquitetura.md` e a spec, o plano e o contrato da feature.
2. Implementar com testes. `npm run gates` precisa passar com zero warnings.
3. A feature é avaliada por um agente que não a implementou (`docs/avaliacao/prompt-avaliador.md`).

### API

- Módulo novo: `apps/api/src/modules/<nome>/` com `routes`, `service` e `repository`; registre-o em `modules/index.ts`.
- Camadas: `routes` valida com Zod (`parseInput`) e responde (`sendResult`); `service` devolve `Result<T>`; só o `repository` usa Drizzle.
- Guardas em `onRequest`, antes da leitura do corpo: `{ onRequest: requireParticipant }` ou `requireOrganizer`; em rota com corpo para um evento, `ownEventOnly(events)` (`modules/events/events.guards.ts`), que também confere a posse; o usuário vem de `currentUser(request)`, nunca do corpo.
- Cada módulo tem escopo próprio no Fastify: a API de parceiros pode definir seu `setErrorHandler` para responder sem envelope.
- Migration aplicada não é editada. Features em paralelo: quem integrar depois apaga a própria migration e gera de novo.

### Eventos (o que as próximas features reutilizam)

| Precisa de | Use |
|---|---|
| Travar o evento antes de mexer nele ou nos ingressos | `lockEvent(tx, eventId)` em `modules/events/events.repository.ts` |
| Contar vagas ocupadas | `countOccupiedSeats(dbOuTx, ids)` em `modules/events/occupancy.repository.ts` (ponto único: ingressos `pending` e `confirmed`) |
| Saber se está à venda | `isOnSale(event)` e `availableSeats(event, ocupadas)` em `events.types.ts`; em SQL, `onSaleCondition` |
| Listar eventos à venda | `services.events.listOnSale()` |
| Conferir a posse | `services.events.getOwn(organizerId, eventId)`; dentro de transação, compare `event.organizerId` depois do `lockEvent` |
| Formatar data na API | `toSaoPauloIso(date)` em `shared/time.ts` |

### Ingressos e gateway

| Precisa de | Use |
|---|---|
| Comprar (vitrine e parceiros) | `services.tickets.purchase({ eventId, buyer: { userId, email }, cardNumber })`; `userId` é `null` sem conta; devolve `not_found` ou `conflict` (`SOLD_OUT`) |
| Validar o cartão | `cardNumberSchema` em `modules/tickets/card.ts`, antes de chamar o serviço. O número nunca é gravado nem logado |
| Ler um ingresso | `findById(dbOuTx, id)` e `findByCode(dbOuTx, code)` em `modules/tickets/tickets.repository.ts`; `checkedIn` é `checkedInAt !== null` |
| Resposta do gateway | `createGatewayProcessor` em `modules/tickets/gateway.ts`, ligado só em `main.ts`; só altera ingresso `pending`. Em testes, `processDue(instante)` |

Atalhos de compra para testes de integração: `salesDriver` em `apps/api/src/test/sales.ts`.

A API de parceiros está em `modules/partner/`: sem envelope, com `setErrorHandler` próprio (`partner.errors.ts`) e chave em `PARTNER_API_KEY` (`shared/config.ts`). `InvalidCharacterError.source` diz se o byte NUL veio de parâmetro, consulta ou corpo.

Estilos: CSS próprio em `apps/web/src/styles/` (`tokens.css` e `app.css`, classes `card`, `btn--*`, `field`, `alert--*`, `badge--*`), sem biblioteca. Cores e espaços saem dos tokens.

Na web: `PurchaseSlot.tsx` é a compra na vitrine; `features/tickets/` tem "Meus ingressos"; `features/events/sections/` tem uma seção por arquivo na página de gestão (`CheckInSection`, `CancellationSection`, `DashboardSection`), todas com `SectionProps`. Para carregar dados há `useLoad`, para erros `ErrorList`, e para datas e valores `features/events/format.ts`.

### Check-in

`POST /api/organizer/events/:id/checkins` (módulo `modules/checkin/`) responde 200 `{outcome, message}` nas cinco situações de leitura. É o único ponto que grava `checked_in_at`, com o evento travado; na web é a `CheckInSection`.

### Cancelamento

`POST /api/organizer/events/:id/cancel` (módulo `modules/cancellation/`, sem corpo) responde `{id, status, refunded, cancelled}`; rascunho e evento já cancelado respondem 409. Na web é a `CancellationSection`.

O que a F07 pode assumir de um evento `cancelled`:

- não sobra ingresso `pending` nem `confirmed`: os confirmados viram `refunded` e os pendentes, `cancelled`; `declined` não muda;
- `refunded` inclui quem já tinha feito check-in, com `checked_in_at` preservado;
- os jobs do gateway continuam na fila e recebem `processed_at` sem alterar o ingresso;
- mensagens de sucesso da página de gestão somem em evento cancelado (`DetailsSection` esconde o aviso e `CheckInSection` recria o formulário pela chave do status).

### Painel

`GET /api/organizer/events/:id/dashboard` (módulo `modules/dashboard/`) responde `{confirmed, pending, checkIns, availableSeats, revenueCents, refunded}`, calculados dos ingressos em uma transação `repeatable read` somente leitura, sem lock. Na web é a `DashboardSection`, que recarrega quando o evento muda; vendas e check-ins aparecem ao recarregar a página.

### Testes

- Integração: `createTestApp()` de `apps/api/src/test/helpers.ts`, com `reset()` e `loginAs(email)`, sobre PostgreSQL real.
- Web: `renderApp(rota, respostas)` de `apps/web/src/test/render-app.tsx`.

## Convenções

- Comentários, mensagens e commits em português, com acentos; arquivos com LF.
- Sem `any`; dependências apenas gratuitas e com versão fixada.
- Nunca registrar em log senha, token ou chave. Erros vão para o log só nas chaves `err` ou `error`, onde são sanitizados.
