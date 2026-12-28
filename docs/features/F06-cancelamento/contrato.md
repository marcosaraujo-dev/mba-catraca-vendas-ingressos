# F06 — Cancelamento de evento: contrato

## Pré-requisitos

Os da [F01](../F01-fundacao/contrato.md#pré-requisitos). Produto no ar com `npm run up`, banco novo (`CATRACA_PROJECT` próprio); contas da seed. A = `organizador.a@catraca.dev`, B = `organizador.b@catraca.dev`, P = `participante@catraca.dev`; chave de parceiro do README. Atrasos padrão do gateway.

O banco é consultado assim:

```sh
docker compose -p $CATRACA_PROJECT exec -T db psql -U catraca -d catraca -c "select ..."
```

"Evento misto": publicado, com lotação maior que o número de compras, e ingressos comprados pelos dois canais: confirmado, confirmado com check-in feito, pendente (final 0003), pendente (final 0004) e recusado (final 0002).

## Itens

| Item | Verificação | Esperado |
|---|---|---|
| T01 | A cancela um evento misto pela página de gestão ("Cancelar evento" e "Confirmar cancelamento"), antes de 30 s das compras lentas | status "Cancelado"; em até 10 s os confirmados (com e sem check-in) ficam `refunded` e os pendentes `cancelled`; o recusado continua `declined`; `checked_in_at` preservado |
| T02 | A clica "Cancelar evento" e depois "Voltar" | nada muda: nenhuma requisição de cancelamento |
| T03 | 45 s depois das compras lentas do T01, consultar ingressos e `gateway_jobs` | status iguais aos do T01; `processed_at` preenchido nos jobs dos ingressos que estavam pendentes |
| T04 | depois do T01: vitrine e `GET /api/partner/events` | o evento não aparece em nenhuma |
| T05 | evento cancelado com vagas sobrando: compra pela API de parceiros e por P (`POST /api/events/{id}/purchases` e pela vitrine aberta antes do cancelamento) | parceiro 404 `event_not_available`; vitrine e API interna recusam com 404; nenhum ingresso criado |
| T06 | `GET /api/partner/tickets/{ticketId}` dos ingressos do T01 e "Meus ingressos" de P | `refunded`/`cancelled` na API; "estornado"/"cancelado" na tela |
| T07 | check-in no evento do T01: código antes confirmado, antes pendente, já utilizado, código de outro evento e inexistente | "Evento cancelado" nos três primeiros; "Ingresso inválido para este evento" nos dois últimos |
| T08 | A, no evento cancelado, chama `PUT /api/organizer/events/{id}`, `.../publish` e `.../cancel` | 409 nos três; evento inalterado; a página não mostra formulário de edição, "Publicar" nem "Cancelar evento" |
| T09 | duas abas de A: uma cancela; na outra, desatualizada, salvar a edição e, em outra rodada, "Cancelar evento" | 409 com mensagem visível; a aba passa a mostrar o estado cancelado; nada muda no evento |
| T10 | rascunho: chamada direta de cancelamento; página de gestão; depois, aba desatualizada com o rascunho clicando "Publicar" após o evento ter sido publicado e cancelado em outra | 409 e sem botão no rascunho; a aba desatualizada recebe 409 e o evento continua cancelado |
| T11 | cancelamento por B, por P e sem sessão, e por A em evento inexistente; B abre a página de gestão de A | 404, 403, 401 e 404; nada muda; B vê "Não encontrado" sem controles |
| T12 | duplo clique em "Confirmar cancelamento" | uma única requisição; nenhuma mensagem de erro |
| T13 | publicar e cancelar na mesma página aberta; fazer um check-in liberado e cancelar em seguida | não sobram as mensagens "Evento publicado." nem "Entrada liberada" |
| T14 | pelo menos 5 rodadas, cada uma em um evento novo: 30 compras simultâneas pela API com o cancelamento disparado no meio | depois de 45 s, nenhum ingresso `pending` nem `confirmed` nos eventos cancelados; toda compra respondida com 202 termina `cancelled` ou `refunded` (ou `declined`, se o gateway recusou antes do cancelamento) |
| T15 | `npm run gates` | 0, com testes sobre PostgreSQL real de cancelamento simultâneo a compra, gateway e check-in |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F06-01 | T02, T08, T09, T10, T11, T12 |
| CA-F06-02 | T01 |
| CA-F06-03 | T03 |
| CA-F06-04 | T05 |
| CA-F06-05 | T14, T15 |
| XF-F02-F06 | T04, T08, T13 |
| XF-F03-F06 | T01, T03, T06 |
| XF-F04-F06 | T04, T05, T06 |
| XF-F05-F06 | T07 |
