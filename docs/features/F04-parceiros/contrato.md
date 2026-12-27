# F04 — API de parceiros: contrato

## Pré-requisitos

Os da [F01](../F01-fundacao/contrato.md#pré-requisitos). Produto no ar com `npm run up`, banco novo (`CATRACA_PROJECT` próprio); contas da seed. `API=http://localhost:$CATRACA_PORT`, `KEY=catraca-partner-key`. Eventos são criados e publicados pela interface ou pela API interna do organizador A. Atrasos padrão do gateway.

Check-in (F05) e cancelamento (F06) não fazem parte desta feature: os estados que eles produzem são preparados no banco, que não publica porta:

```sh
docker compose -p $CATRACA_PROJECT exec -T db psql -U catraca -d catraca -c "select id, status, checked_in_at, buyer_user_id from tickets"
```

## Itens

| Item | Verificação | Esperado |
|---|---|---|
| T01 | criar um rascunho, um publicado e um evento posto como `cancelled` no banco; `GET /api/partner/events` | 200, array só com o publicado |
| T02 | conferir o item da listagem de um evento de R$ 100,00 com data informada em `-03:00` | exatamente `id`, `name`, `startsAt` (`AAAA-MM-DDTHH:MM:SS-03:00`), `priceCents` 10000 e `availableSeats`; sem envelope e sem outros campos |
| T03 | publicar pela página de gestão um evento novo e listar antes e depois; mudar preço e lotação | ausente como rascunho; depois presente com `priceCents` e `availableSeats` corretos, refletindo as mudanças |
| T04 | comprar com finais 0001 e 0004, listando antes e depois de cada resposta do gateway | `availableSeats` é a lotação menos pendentes e confirmados; a recusa devolve a vaga |
| T05 | compra válida medindo o tempo, e consulta até 5 s depois | 202 em menos de 1 s com exatamente `ticketId`, `code`, `status` `pending`; depois `confirmed`; no banco, `buyer_user_id` nulo e e-mail em minúsculas |
| T06 | nas três rotas, sem `X-Api-Key`, com chave vazia e com chave errada, inclusive com corpo quebrado, `Content-Type` errado, ID inexistente e ID com `%00` | 401 `{"error":"unauthorized"}` em todos; nada criado |
| T07 | compra em evento existente com: campo faltando, e-mail mal formado, e-mail com mais de 254 caracteres, cartão com 15 e 17 dígitos, com letras, cartão numérico, corpo `[]`, sem corpo, JSON quebrado, `text/plain`, XML, corpo de 2 MB e byte NUL no e-mail | 422 `{"error":"invalid_request"}` em todos; nenhum ingresso criado |
| T08 | precedência: corpo inválido em evento inexistente e em evento esgotado; corpo válido em evento inexistente, rascunho, `cancelled` (banco), ID com `%00` e ID de 500 caracteres | 422 nos corpos inválidos; 404 `{"error":"event_not_available"}` nos demais |
| T09 | compra em evento esgotado | 409 `{"error":"sold_out"}` |
| T10 | eventos de lotação 5, 30 compras simultâneas pela API (`seq 30 \| xargs -P 30`), em 5 eventos novos | em cada um, exatamente 5 respostas 202 e 25 respostas 409, e 5 linhas `pending`/`confirmed` no banco |
| T11 | evento de lotação 5: rajada simultânea misturando 15 compras pela vitrine (cookie de participante) e 15 pela API, em 3 eventos novos | soma de 201 e 202 é 5; o restante é 409; 5 linhas ocupando vaga |
| T12 | esgotar pela API e olhar a vitrine; esgotar outro pela vitrine e comprar pela API | "Ingressos esgotados" na vitrine; 409 `sold_out` na API |
| T13 | comprar pela vitrine e consultar o ingresso pela API antes e depois da confirmação | 200 com exatamente `ticketId`, `code`, `eventId`, `status`, `checkedIn` `false`; `code` igual ao de "Meus ingressos" |
| T14 | pôr ingressos no banco como `refunded`, `cancelled` e com `checked_in_at` preenchido, e consultar | o `status` correspondente; `checkedIn` `true` no último |
| T15 | consultar ID inexistente, ID malformado, ID com `%00` e ID de 500 caracteres | 404 `{"error":"ticket_not_found"}` |
| T16 | procurar a chave e o número de um cartão usado em `docker compose logs app`; procurar o cartão no `pg_dump` | não aparecem |
| T17 | subir com `PARTNER_API_KEY` diferente no ambiente do serviço `app` (arquivo de override fora do repositório) | a chave nova funciona e a padrão responde 401 |
| T18 | `README.md` | endereço da API, chave e exemplo das três rotas que funcionam como escritos |
| T19 | `npm run gates` | 0, com testes das três rotas sobre PostgreSQL real, inclusive a rajada |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F04-01 | T01, T02 |
| CA-F04-02 | T04 |
| CA-F04-03 | T05 |
| CA-F04-04 | T07, T08, T09, T10 |
| CA-F04-05 | T13, T14, T15 |
| CA-F04-06 | T06, T17 |
| XF-F02-F04 | T01, T03 |
| XF-F03-F04 | T11, T12, T13 |
