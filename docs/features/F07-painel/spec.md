# F07 — Painel do evento: spec

PRD: seção F07 e XF-F02-F07 a XF-F06-F07. Base técnica: [`docs/arquitetura.md`](../../arquitetura.md).

## Escopo

Painel com os seis números de R12 na página de gestão. Sem migration e sem contadores: tudo é calculado a partir dos ingressos.

## Consome

- F02: evento, posse, `availableSeats`, página de gestão (`DashboardSection`, com `SectionProps`).
- F03 e F04: ingressos dos dois canais, com o preço gravado em cada um.
- F05: `checked_in_at`. F06: status `refunded` e evento `cancelled`.

## Definições

| Número | Campo da API | Cálculo |
|---|---|---|
| Confirmados | `confirmed` | ingressos `confirmed`, com ou sem check-in |
| Pendentes | `pending` | ingressos `pending` |
| Check-ins | `checkIns` | ingressos `confirmed` com `checked_in_at` preenchido. Estornados preservam a marca e não contam |
| Vagas disponíveis | `availableSeats` | `availableSeats(event, ocupadas)`, com as ocupadas vindas de `countOccupiedSeats`; zero em evento cancelado |
| Receita | `revenueCents` | soma de `tickets.price_cents` dos `confirmed`; zero sem ingresso |
| Estornados | `refunded` | ingressos `refunded` |

## API

Módulo `apps/api/src/modules/dashboard/` (`routes`, `service`, `repository`).

`GET /api/organizer/events/:id/dashboard`, só organizador.

| Situação | Resposta |
|---|---|
| sem sessão / participante | 401 / 403 |
| evento inexistente ou de outro organizador | 404, sem dados |
| evento próprio, em qualquer status | 200 `{confirmed, pending, checkIns, availableSeats, revenueCents, refunded}` |

- Os seis números são lidos em **uma transação `repeatable read` somente leitura**, para saírem do mesmo instante. Sem `FOR UPDATE`: a leitura não bloqueia vendas.
- Rascunho responde zeros e vagas iguais à lotação.
- A receita pode passar do limite de `integer`: o total não é convertido para `int` no SQL.

## Web

`DashboardSection`, com o título "Painel" e os seis rótulos, nesta ordem: "Confirmados", "Pendentes", "Check-ins", "Vagas disponíveis", "Receita" (como `R$ 0,00`) e "Estornados".

- O painel é carregado ao abrir a página.
- Ele é carregado de novo quando o evento recarregado muda (edição, publicação ou cancelamento na própria página), sem F5.
- Check-in e vendas feitos depois aparecem ao recarregar a página (o brief dispensa tempo real).
- Erro na leitura usa `ErrorList`, sem derrubar o resto da página.
