# F05 — Check-in: spec

PRD: seção F05, XF-F02-F05 e XF-F03-F05. Base técnica: [`docs/arquitetura.md`](../../arquitetura.md).

## Escopo

Check-in por código na página de gestão do evento. Fora: rotas de parceiro (F04), cancelamento (F06), painel (F07). Sem migration.

## Consome

- F02: página de gestão (`CheckInSection`, com `SectionProps`), `lockEvent` e a posse do evento.
- F03: `findByCode(tx, code)`, o status do ingresso e a coluna `checked_in_at`.

## API

Módulo `apps/api/src/modules/checkin/` (`routes`, `service`, `repository`).

`POST /api/organizer/events/:id/checkins`, corpo `{code}`, só organizador.

Resposta 200 `{outcome, message}` para as cinco situações: são resultados de uma leitura, não falhas da requisição (por isso não usam 409).

| Ordem | Condição | `outcome` | `message` |
|---|---|---|---|
| 1 | código não existe ou é de outro evento | `invalid_for_event` | Ingresso inválido para este evento |
| 2 | evento cancelado | `event_cancelled` | Evento cancelado |
| 3 | ingresso não está `confirmed` | `not_confirmed` | Ingresso não confirmado |
| 4 | `checked_in_at` preenchido | `already_used` | Ingresso já utilizado |
| 5 | nenhuma das anteriores | `granted` | Entrada liberada |

- Código: espaços nas pontas removidos e maiúsculas/minúsculas ignoradas (D06). Qualquer texto não vazio que não seja um código do evento cai na situação 1, sem erro de formato. A exceção é o byte NUL, recusado com 422 em toda a API.
- `code` ausente, que não é texto ou vazio depois do `trim`: 422.
- Sem sessão 401; participante 403; evento inexistente ou de outro organizador 404, sem dados. A posse é respondida antes da validação do corpo, como na edição de evento da F02.
- Uma transação `READ COMMITTED`, só com `tx`: `lockEvent`; posse; validação; `findByCode`; a lista acima; marca `checked_in_at`. O lock do evento garante uma única liberação em leituras simultâneas (R10).

## Web

Na seção de check-in da página de gestão:

- campo "Código do ingresso" e botão "Validar", para evento publicado ou cancelado; rascunho não mostra o campo;
- a mensagem exata em um elemento próprio (`role="status"`), sem texto a mais;
- a mensagem anterior some a cada novo envio, e o campo é limpo depois de uma leitura respondida;
- o botão fica desabilitado durante o envio, e um segundo envio (Enter ou duplo clique) não dispara outra leitura;
- erro de API usa `ErrorList`.
