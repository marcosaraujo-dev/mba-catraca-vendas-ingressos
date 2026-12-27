# F05 — Check-in: contrato

## Pré-requisitos

Os da [F01](../F01-fundacao/contrato.md#pré-requisitos). Produto no ar com `npm run up`, banco novo (`CATRACA_PROJECT` próprio); contas da seed. A = `organizador.a@catraca.dev`, B = `organizador.b@catraca.dev`, P = `participante@catraca.dev`. Ingressos são comprados pela vitrine (a API de parceiros é a F04). Atrasos padrão do gateway.

Cancelamento (F06) não faz parte desta feature: evento e ingressos cancelados são preparados no banco, que não publica porta:

```sh
docker compose -p $CATRACA_PROJECT exec -T db psql -U catraca -d catraca -c "update events set status = 'cancelled' where id = '...'"
```

## Itens

| Item | Verificação | Esperado |
|---|---|---|
| T01 | P compra com final 0001, lê o código em "Meus ingressos"; A informa o código na página de gestão depois de confirmado | "Entrada liberada" |
| T02 | A informa o mesmo código de novo, também em minúsculas e com espaços nas pontas | "Ingresso já utilizado" |
| T03 | código de ingresso pendente (final 0003, antes da resposta) e de ingresso recusado (final 0002) | "Ingresso não confirmado" |
| T04 | `ZZZZZZZZ`, texto qualquer, 500 caracteres, código de outro evento de A e código de evento de B | "Ingresso inválido para este evento" em todos, sem marcar check-in |
| T05 | evento posto como `cancelled` no banco: código confirmado, pendente e já utilizado; código de outro evento; código inexistente | "Evento cancelado" nos três primeiros; "Ingresso inválido para este evento" nos dois últimos; o campo continua disponível |
| T06 | ingresso posto como `refunded` e como `cancelled` no banco, com o evento publicado | "Ingresso não confirmado" |
| T07 | 20 requisições simultâneas com o mesmo código confirmado, em 5 ingressos diferentes | em cada um, exatamente 1 `granted` e 19 `already_used`; `checked_in_at` gravado uma vez |
| T08 | duplo clique no botão "Validar" e Enter repetido, com código confirmado | uma única requisição de check-in; a tela mostra "Entrada liberada" |
| T09 | B, P e visitante abrem a página de gestão do evento de A | B vê "Não encontrado" sem campo de check-in; P e visitante não têm acesso à área do organizador |
| T10 | `POST /api/organizer/events/{id}/checkins` por B, P e sem sessão, com código válido e com corpo inválido; por A em evento inexistente | 404, 403, 401; 404 para evento inexistente; nenhum ingresso marcado |
| T11 | por A: sem `code`, `code` vazio, só espaços, numérico | 422 com mensagem; nada marcado |
| T12 | rascunho na página de gestão; depois publicado | sem campo no rascunho; com campo depois de publicar |
| T13 | informar códigos em sequência com resultados diferentes | cada leitura mostra só a própria mensagem, com o texto exato; o campo é limpo |
| T14 | `npm run gates` | 0, com testes das cinco situações, da posse e das leituras simultâneas sobre PostgreSQL real |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F05-01 | T01, T13 |
| CA-F05-02 | T02, T03, T05, T06 |
| CA-F05-03 | T04 |
| CA-F05-04 | T07, T08 |
| CA-F05-05 | T09, T10 |
| XF-F02-F05 | T09, T10, T12 |
| XF-F03-F05 | T01, T03 |
