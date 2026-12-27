# F03 — Compra, gateway e Meus ingressos: contrato

## Pré-requisitos

Os da [F01](../F01-fundacao/contrato.md#pré-requisitos). Produto no ar com `npm run up`, banco novo (`CATRACA_PROJECT` próprio); contas da seed. A = `organizador.a@catraca.dev`, P = `participante@catraca.dev`. Os atrasos são os padrão do produto.

Consulta ao banco (ele não publica porta):

```sh
docker compose -p $CATRACA_PROJECT exec -T db psql -U catraca -d catraca -c "select id, status, price_cents from tickets"
```

Cartões usados: `400000000000` seguido do final indicado (ex.: `4000000000000001`).

## Itens

| Item | Verificação | Esperado |
|---|---|---|
| T01 | P compra pela interface um evento publicado, cartão final 0001, e abre "Meus ingressos" | mensagem de compra registrada; ingresso "pendente" com evento e código; recarregando, "confirmado" em até 5 s |
| T02 | `POST /api/events/{id}/purchases` medindo o tempo | 201 `pending` em menos de 1 s; `availableSeats` cai 1 de imediato |
| T03 | comprar com finais 0002 e 1234 | "recusado" em até 5 s; `availableSeats` volta |
| T04 | comprar com finais 0003 e 0004 | `pending` e vaga ocupada aos 25 s; aos 41 s, `confirmed` e `declined`, com a vaga da recusa liberada |
| T05 | comprar 20 ingressos variados e comparar os códigos | todos únicos, 8 caracteres `A-Z0-9`; índice único em `tickets.code` |
| T06 | criar participante novo pela interface, comprar e abrir "Meus ingressos"; fazer o mesmo como P | cada um vê só os seus; a API de um nunca devolve ingresso do outro |
| T07 | evento de lotação 1 esgotado: vitrine como visitante e como participante; tentar pela página aberta antes e pela API | "Ingressos esgotados" no lugar da compra e como resposta; API 409 `SOLD_OUT`; comprar a última vaga mantém a mensagem de sucesso |
| T08 | eventos de lotação 5, 30 `POST` simultâneos com cookie de participante, em 5 eventos novos (`seq 30 \| xargs -P 30`) | em cada um, exatamente 5 respostas 201 e 25 respostas 409, e 5 linhas `pending`/`confirmed` no banco |
| T09 | cartão ausente, com 15 e 17 dígitos, com letras, com espaços e como número JSON | 422 em todos; nenhum ingresso criado |
| T10 | procurar o número de um cartão usado em `docker compose logs app` e no `pg_dump` do banco | não aparece |
| T11 | compra como visitante e como organizador, pela API | 401 e 403, nada criado |
| T12 | compra de rascunho, de ID inexistente, de ID malformado e de evento posto como `cancelled` no banco | 404 sem criar ingresso (422 aceito só para ID com byte NUL); rascunho não aparece na vitrine |
| T13 | com 2 vagas ocupadas, reduzir a lotação para 1; depois para 2; depois aumentar | 422 com mensagem; aceito; aceito e a vitrine volta a vender |
| T14 | comprar, mudar o preço do evento, comprar de novo | o primeiro ingresso mantém o valor antigo em "Meus ingressos" e no banco; o segundo tem o novo |
| T15 | comprar com final 0003, `docker compose restart app` antes da resposta | após no máximo 45 s da compra, `confirmed` |
| T16 | comprar com finais 0001 e 0002, mudar o status no banco para `cancelled` e `refunded` antes da resposta | 10 s depois, os status continuam os que foram postos |
| T17 | abrir `/meus-ingressos` deslogado e como organizador; vitrine como visitante e organizador | login e "Acesso negado"; "Entrar para comprar" para visitante; organizador sem compra |
| T18 | `npm run gates` | 0, com testes de rajada, gateway, isolamento e vagas sem mock |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F03-01 | T01, T02 |
| CA-F03-02 | T01, T03, T04 |
| CA-F03-03 | T05, T06 |
| CA-F03-04 | T07 |
| CA-F03-05 | T08 |
| CA-F03-06 | T09 |
| CA-F03-07 | T13, T14 |
| CA-F03-08 | T15 |
| XF-F01-F03 | T06, T11, T17 |
| XF-F02-F03 | T01, T12, T13, T14 |
