# F03 — Compra, gateway e Meus ingressos: spec

PRD: seção F03, XF-F01-F03 e XF-F02-F03. Base técnica: [`docs/arquitetura.md`](../../arquitetura.md).

## Escopo

Compra de um ingresso pela vitrine, gateway simulado assíncrono, "Meus ingressos" e a contagem real de vagas ocupadas. Fora: rotas de parceiro (F04), check-in (F05), cancelamento (F06), painel (F07).

## Provê

- Tabela `tickets` com os cinco status e a marca de check-in, para F04, F05, F06 e F07 não precisarem alterar o modelo.
- Serviço de compra único, com entrada `{ eventId, buyer: { userId | null, email }, cardNumber já validado }`, usado pela vitrine e depois pela API de parceiros.
- Leituras `findById` e `findByCode` no repositório de ingressos, aceitando `Db` ou `Tx`. A F04 e a F05 só as consomem.
- Validação do cartão exportada, para a F04 usar a mesma regra.
- `countOccupiedSeats` implementado, mantendo a assinatura.

## Modelo (uma migration)

`tickets`:

| Coluna | Tipo |
|---|---|
| `id` | `text` `tkt_`, chave |
| `code` | `text` único |
| `event_id` | `text` -> `events` |
| `buyer_user_id` | `text` -> `users`, **anulável** (compra por parceiro não tem conta) |
| `buyer_email` | `text`, em minúsculas |
| `price_cents` | `integer`, preço do evento no momento da compra |
| `status` | enum `pending`, `confirmed`, `declined`, `cancelled`, `refunded` |
| `checked_in_at` | `timestamptz` anulável; `checkedIn` é derivado |
| `created_at` | `timestamptz` |

Índices em `(event_id, status)` e `buyer_user_id`.

`gateway_jobs`: `ticket_id` (chave, -> `tickets`), `approve boolean`, `due_at timestamptz`, `processed_at timestamptz` anulável. Índice parcial em `due_at` com `processed_at IS NULL`.

O número do cartão não é gravado em tabela nenhuma nem aparece em log: só o resultado já decidido (`approve`).

## Regras de compra

- Cartão: texto com exatamente 16 dígitos (`^\d{16}$`). Fora disso, 422 sem criar nada.
- Ordem: 422 (cartão), 404 (evento inexistente, rascunho ou cancelado), 409 (`SOLD_OUT`, mensagem "Ingressos esgotados").
- Uma única transação `READ COMMITTED`: `lockEvent`; `isOnSale`; contagem de ocupadas em statement separado; insert do ingresso `pending` com o preço do evento travado; insert do job.
- Dentro da transação só se usa `tx`. Consultar por `db` com o lock na mão pode esgotar o pool durante uma rajada.
- Código: 8 caracteres de `A-Z0-9`, sorteados com `node:crypto`. Colisão é tratada com `ON CONFLICT DO NOTHING RETURNING` e nova tentativa; capturar a violação de unicidade não serve, porque a transação já estaria abortada.
- O mesmo participante pode comprar mais de um ingresso, um por compra.

## Gateway

| Final do cartão | Resultado | Atraso sorteado |
|---|---|---|
| 0001 | aprova | 2 a 4 s |
| 0003 | aprova | 31 a 39 s |
| 0004 | recusa | 31 a 39 s |
| 0002 e qualquer outro | recusa | 2 a 4 s |

- `due_at` é calculado depois de obtido o lock. Gravação e comparação usam o relógio da aplicação (`now()` do PostgreSQL é o início da transação e erraria depois de espera por lock).
- O processador lê os jobs vencidos sem lock e, para cada um, abre uma transação: `lockEvent`; `UPDATE` do ingresso **somente se `status = 'pending'`**; marca o job como processado. O ingresso nunca é travado antes do evento.
- Polling de até 500 ms, sem ciclos sobrepostos, com poucos jobs em paralelo (menos que o pool). A falha de um job não impede os outros; ele fica para o ciclo seguinte, e o erro vai para o log na chave `err`.
- O processador só é ligado pelo servidor (`main.ts`), começa com a aplicação pronta e, ao fechar, termina o ciclo em andamento antes de o pool encerrar. Nos testes, o processamento é chamado diretamente com o instante desejado; não há variável de ambiente para encurtar atrasos.
- Job vencido durante uma parada é processado quando o serviço volta.

## API

| Rota | Quem | Comportamento |
|---|---|---|
| `POST /api/events/:id/purchases` | participante | `{cardNumber}`: 201 `{ticketId, code, status: "pending"}`; 422, 404 ou 409 |
| `GET /api/my/tickets` | participante | só os do próprio usuário, mais recentes primeiro: `{id, code, status, priceCents, event: {id, name, venue, startsAt}}` |

Sem sessão: 401. Organizador: 403. O comprador vem da sessão, nunca do corpo. Compras sem conta (`buyer_user_id` nulo) não aparecem em "Meus ingressos", ainda que o e-mail coincida.

## Vagas

`countOccupiedSeats` conta os ingressos `pending` e `confirmed`, agrupados por evento. A vitrine e a edição de evento da F02 passam a refletir a ocupação sem mudar.

## Web

- Vitrine, em cada evento:
  - sem vaga: "Ingressos esgotados", para qualquer pessoa;
  - visitante: link "Entrar para comprar";
  - participante: campo do número do cartão e botão "Comprar", desabilitado durante o envio;
  - organizador: nada.
- Sucesso: "Compra registrada. Acompanhe em Meus ingressos.", com link. A mensagem permanece mesmo que a compra tenha levado a última vaga.
- Tentativa em página desatualizada: "Ingressos esgotados" e a vitrine é recarregada.
- `/meus-ingressos` (só participante), com link no menu: evento, data e hora, local, valor pago, status (pendente, confirmado, recusado, cancelado, estornado) e código. Sem ingressos: "Você ainda não comprou ingressos."
