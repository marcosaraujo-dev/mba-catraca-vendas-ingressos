# F07 — Painel do evento: contrato

## Pré-requisitos

Os da [F01](../F01-fundacao/contrato.md#pré-requisitos). Produto no ar com `npm run up`, banco novo (`CATRACA_PROJECT` próprio); contas da seed. A = `organizador.a@catraca.dev`, B = `organizador.b@catraca.dev`, P = `participante@catraca.dev`; chave de parceiro do README. Atrasos padrão do gateway.

O banco é consultado assim:

```sh
docker compose -p $CATRACA_PROJECT exec -T db psql -U catraca -d catraca -c "select ..."
```

"Sequência E1" são os passos 2 a 10 do Fluxo do avaliador ([`desafio/desafio.md`](../../../desafio/desafio.md)); "sequência E3", os passos 12 a 14. "Painel" é o da página de gestão, conferido na tela.

A rajada do T10 é o comando do passo 15:

```sh
seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
  -X POST "$API/api/partner/events/$E4/purchases" \
  -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c
```

## Itens

| Item | Verificação | Esperado |
|---|---|---|
| T01 | evento recém-criado em rascunho (lotação 5) e, depois, publicado sem vendas | painel com os seis rótulos: Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 5, Receita `R$ 0,00`, Estornados 0 |
| T02 | sequência E1 até o passo 6: C1 confirmado pela vitrine e T2 pendente pela API | antes de 30 s de T2: Confirmados 1, Pendentes 1, Vagas 0, Receita `R$ 100,00` |
| T03 | passo 8: 45 s depois, painel; depois, T3 confirmado | após a recusa: Pendentes 0, Vagas 1, Receita `R$ 100,00`; após T3: Confirmados 2, Vagas 0, Receita `R$ 200,00` |
| T04 | passo 9: reduzir a lotação para 1; preço para R$ 150,00 e lotação para 3; comprar T4 | redução recusada; na mesma página, sem recarregar, Vagas 1 após a edição e Receita inalterada; após T4 confirmado: Confirmados 3, Pendentes 0, Check-ins 0, Vagas 0, Receita `R$ 350,00`, Estornados 0 |
| T05 | passo 10: os quatro check-ins e recarregar | Check-ins 1; Confirmados 3 e Receita `R$ 350,00` inalterados |
| T06 | comparar o painel de E1 com `select status, count(*), sum(price_cents), count(checked_in_at) ... group by status` | os seis números batem com os ingressos; o schema não tem coluna de contador nem de total |
| T07 | sequência E3 (lotação 5), com a página de gestão aberta antes das compras e o cancelamento feito nela | logo após confirmar, sem recarregar: Confirmados 0, Pendentes 0, Check-ins 0, Vagas 0, Receita `R$ 0,00`, Estornados 1; iguais após 45 s e após recarregar (passo 14) |
| T08 | evento com confirmado **com check-in feito**, confirmado sem check-in, pendente e recusado, com vagas sobrando; cancelar | antes: Check-ins 1; depois: Check-ins 0, Vagas 0, Estornados 2, e `checked_in_at` continua preenchido no estornado |
| T09 | evento publicado **sem nenhuma venda** e evento com vagas sobrando: cancelar e ler a tela e `GET .../dashboard` | Vagas disponíveis 0 nos dois |
| T10 | passo 15, em E4 e em E5 | 5×202 e 25×409 em cada; em até 10 s o painel mostra Confirmados 5, Vagas 0 e Receita `R$ 50,00` |
| T11 | aumentar a lotação de um evento com vendas pela página de gestão | Vagas disponíveis aumenta na mesma medida |
| T12 | `GET /api/organizer/events/{id}/dashboard` sem sessão, como P, como B, e como A em ID inexistente e com `%00`; B abre a página de A | 401, 403, 404 e 404 ou 422, sem números; B vê "Não encontrado", sem painel |
| T13 | painel de um evento com receita acima de 2.147.483.647 centavos (lotação 22, preço 100.000.000 centavos, que é o máximo, e 22 compras confirmadas) | 200; Receita `R$ 22.000.000,00` |
| T14 | `npm run gates` | 0, com testes do painel sobre PostgreSQL real |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F07-01 | T01, T06, T12 |
| CA-F07-02 | T03, T04, T06, T13 |
| CA-F07-03 | T01, T04, T07, T09 |
| CA-F06-04 | T07, T08, T09 |
| XF-F02-F07 | T04, T11 |
| XF-F03-F07 | T02, T03 |
| XF-F04-F07 | T02, T03, T10 |
| XF-F05-F07 | T05, T08 |
| XF-F06-F07 | T07, T08 |
