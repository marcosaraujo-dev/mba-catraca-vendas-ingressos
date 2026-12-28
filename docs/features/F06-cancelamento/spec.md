# F06 — Cancelamento de evento: spec

PRD: seção F06, XF-F02-F06, XF-F03-F06, XF-F04-F06 e XF-F05-F06. Base técnica: [`docs/arquitetura.md`](../../arquitetura.md).

## Escopo

Cancelamento irreversível de um evento publicado, com estorno e cancelamento dos ingressos. Fora: painel (F07). Sem migration.

## Consome

- F02: evento com estado `cancelled`, `lockEvent`, posse, página de gestão (`CancellationSection`, com `SectionProps`).
- F03: ingressos, fila do gateway, "Meus ingressos".
- F04 e F05: já tratam evento `cancelled` e ingressos `cancelled`/`refunded`.

## API

Módulo `apps/api/src/modules/cancellation/` (`routes`, `service`, `repository`).

`POST /api/organizer/events/:id/cancel`, sem corpo, só organizador.

| Situação | Resposta |
|---|---|
| sem sessão / participante | 401 / 403 |
| evento inexistente ou de outro organizador | 404, sem dados |
| rascunho | 409 `EVENT_NOT_PUBLISHED` |
| já cancelado | 409 `EVENT_ALREADY_CANCELLED` |
| publicado | 200 `{id, status: "cancelled", refunded, cancelled}` (quantidades de ingressos alterados) |

Uma transação `READ COMMITTED`, só com `tx`: `lockEvent`; posse; estado; evento para `cancelled`; ingressos `confirmed` para `refunded` e `pending` para `cancelled`.

- O efeito é imediato, na própria requisição (R11 pede até 10 s).
- Ingressos `declined` não mudam. `checked_in_at` é preservado.
- Os jobs do gateway não são apagados nem marcados: a resposta tardia é processada e não altera nada, porque `settleJob` só muda ingresso `pending`.
- Não há condição de data: um evento publicado cujo início já passou também pode ser cancelado.
- O lock do evento serializa compra, gateway, check-in, edição e cancelamento: depois do cancelamento não sobra ingresso `pending` nem `confirmed` (CA-F06-05).
- A rota não lê corpo. Corpo ilegível continua sujeito à pendência P03.

## Web

Seção de cancelamento da página de gestão:

- evento publicado: botão "Cancelar evento"; o clique mostra o aviso de que é irreversível, com "Confirmar cancelamento" e "Voltar". Sem `window.confirm`;
- um segundo envio (duplo clique ou Enter) não dispara outra requisição;
- depois do sucesso a página recarrega o evento: status "Cancelado", sem formulário de edição e sem botão de cancelar;
- rascunho e evento cancelado não mostram o botão;
- erro usa `ErrorList`; no 409 a página recarrega o evento e a mensagem permanece visível;
- a seção não exibe o texto "Evento cancelado", reservado ao check-in.

Em evento cancelado, nenhuma seção mantém mensagem de sucesso anterior ("Evento publicado.", "Alterações salvas.", resultado de check-in).
