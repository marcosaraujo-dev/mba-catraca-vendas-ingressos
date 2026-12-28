# F04 — API de parceiros: spec

PRD: seção F04, XF-F02-F04 e XF-F03-F04. Base técnica: [`docs/arquitetura.md`](../../arquitetura.md). O contrato das rotas é o do [brief](../../../desafio/desafio.md) e não muda.

## Escopo

As três rotas `/api/partner`, autenticadas por chave. Fora: check-in (F05), cancelamento (F06), painel (F07). Sem migration, sem tela.

## Consome

- F02: `services.events.listOnSale()`.
- F03: `services.tickets.purchase(...)` com `buyer.userId = null`; `cardNumberSchema`; `findById` do repositório de ingressos.
- F01: a regra de e-mail do cadastro (formato e máximo de 254 caracteres), reaproveitada e não duplicada.

## Módulo

`apps/api/src/modules/partner/` (`routes`, `service`, `repository` quando precisar ler o banco). Só o `repository` usa Drizzle.

## Chave

- Variável `PARTNER_API_KEY`; o padrão é `catraca-partner-key`, definido em `shared/config.ts` e no `compose.yaml`. Vazia conta como ausente.
- A chave chega ao módulo por `buildApp`; `createTestApp()` continua funcionando sem configuração.
- Conferida em `onRequest` no escopo do módulo, antes de ler o corpo, em comparação de tempo constante. Nunca vai para o log.
- Cabeçalho ausente, vazio ou diferente: 401 `{"error":"unauthorized"}`.

## Rotas

Sem envelope. Corpos de resposta têm exatamente os campos abaixo.

| Rota | Sucesso |
|---|---|
| `GET /api/partner/events` | 200, array de `{id, name, startsAt, priceCents, availableSeats}` |
| `POST /api/partner/events/{eventId}/purchases` | 202 `{ticketId, code, status: "pending"}` |
| `GET /api/partner/tickets/{ticketId}` | 200 `{ticketId, code, eventId, status, checkedIn}` |

- A listagem mapeia os cinco campos um a um (`listOnSale()` também devolve `venue`, que não sai). `startsAt` no formato `2026-12-05T21:00:00-03:00`.
- Compra: corpo `{buyerEmail, cardNumber}`; campos extras são ignorados. O e-mail é guardado em minúsculas.
- Consulta: qualquer canal de venda. `checkedIn` é `checkedInAt !== null`.

## Erros

Corpo `{"error": "<código>"}` em todos os casos, inclusive os gerados pelo Fastify. O módulo tem o próprio `setErrorHandler`.

Ordem na compra: 401, 422, 404, 409.

| Situação | Resposta |
|---|---|
| chave ausente ou inválida | 401 `unauthorized` |
| campo ausente, tipo errado, e-mail mal formado, cartão sem 16 dígitos | 422 `invalid_request` |
| JSON inválido, sem corpo, `Content-Type` errado ou ausente, corpo grande demais, byte NUL no corpo ou na query | 422 `invalid_request` |
| evento inexistente, em rascunho, cancelado ou ID malformado (inclusive byte NUL) | 404 `event_not_available` |
| sem vaga | 409 `sold_out` |
| ingresso inexistente ou ID malformado (inclusive byte NUL) | 404 `ticket_not_found` |
| falha inesperada | 500 `internal_error`, com o erro no log na chave `err` |

`rejectNulBytes` lança a mesma classe para parâmetro e corpo: o módulo precisa distinguir os dois. Corpo inválido vem antes do 404, mesmo com ID ruim.

URL com codificação percentual inválida (`%zz`) não chega à rota: é respondida pelo tratamento global, como hoje.
