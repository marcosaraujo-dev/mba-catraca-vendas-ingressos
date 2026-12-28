# Arquitetura compartilhada

Vale para todas as features. Specs de feature não repetem o que está aqui.

## Estrutura

```
apps/api/src/
  app.ts            monta o Fastify e registra os módulos
  main.ts           migration, seed e listen
  db/               schema.ts, client.ts, migrations/, seed.ts
  shared/           result.ts, errors.ts, guards.ts, config.ts, logger.ts
  modules/<nome>/   <nome>.routes.ts, <nome>.service.ts, <nome>.repository.ts, testes
apps/web/src/
  app/              rotas, layout, sessão, cliente HTTP
  features/<nome>/  páginas e componentes da feature
  styles/           tokens de design e folha de estilo
scripts/            up.mjs, down.mjs, gates.mjs, traceability.mjs (só APIs do Node, compatíveis com Node 18)
```

Módulos: `auth` (F01), `events` (F02), `tickets` (F03), `partner` (F04), `checkin` (F05), `cancellation` (F06), `dashboard` (F07).

## Camadas

- `routes`: valida entrada com Zod, chama o service e traduz o resultado em HTTP. Sem regra de negócio.
- `service`: regras de negócio. Devolve `Result<T>`; exceção só para falha inesperada.
- `repository`: único lugar com SQL/Drizzle.

## API interna (`/api/...`)

Envelope: `{ success, data?, errors?: [{ field?, code, message }], timestamp }`. Validações acumulam todos os erros. Mensagens em português.

Status: 200/201 sucesso, 401 sem sessão, 403 papel errado, 404 inexistente ou de outro organizador, 409 conflito de estado, 422 validação.

A API de parceiros (`/api/partner/...`) **não** usa o envelope: segue o JSON do brief.

## Sessão

Cookie `catraca_session`, `HttpOnly`, `SameSite=Lax`, com token aleatório. O banco guarda só o hash do token. Senha com `scrypt` do `node:crypto`. Guardas `requireParticipant` e `requireOrganizer` em `shared/guards.ts`.

## Banco

PostgreSQL. IDs são `text` gerados pela aplicação com prefixo (`usr_`, `evt_`, `tkt_`). Dinheiro em centavos (`integer`). Datas em `timestamptz`. Cada feature acrescenta a própria migration; migration aplicada não é editada.

## Concorrência

Toda mutação de evento ou ingresso roda em transação e faz `SELECT ... FOR UPDATE` na linha do evento **antes** de tocar nos ingressos. Contagem de vagas é um statement separado, depois do lock. Nível de isolamento: `READ COMMITTED`.

## Ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `CATRACA_PROJECT` | `catraca` | nome do projeto Compose (gates usam `<nome>-gates`) |
| `CATRACA_PORT` | `8080` | porta publicada no host |
| `PARTNER_API_KEY` | `catraca-partner-key` | chave da API de parceiros |

O banco não publica porta. Sem `container_name`. Nenhum arquivo `.env` é necessário.
