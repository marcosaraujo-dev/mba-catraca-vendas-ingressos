# F02 — Eventos: contrato

## Pré-requisitos

Os da [F01](../F01-fundacao/contrato.md#pré-requisitos). Produto no ar com `npm run up`; contas da seed. A = `organizador.a@catraca.dev`, B = `organizador.b@catraca.dev`, P = `participante@catraca.dev`. Banco novo (usar `CATRACA_PROJECT` próprio).

## Itens

| Item | Verificação | Esperado |
|---|---|---|
| E01 | como A, criar evento pela interface (lotação 2, `100,00`, mês seguinte) | aparece na lista como rascunho, com `R$ 100,00` e a data e hora digitadas |
| E02 | `POST /api/organizer/events` com nome e local vazios, lotação 0, preço 0 | 422 com um erro por campo, nada criado |
| E03 | lotação 1,5; lotação e preço acima de `integer`; nome com 10000 caracteres; data `2030-02-31`; `startsAt` sem deslocamento | 422 em todos, nunca 500 |
| E04 | criar e editar com data de ontem, pela interface e pela API | rejeitado nos dois canais e nas duas operações; dados anteriores intactos |
| E05 | enviar `"status":"published"` na criação; consultar `/` deslogado e `GET /api/events` | nasce rascunho e não aparece |
| E06 | publicar pela página de gestão | aparece em `/` e em `GET /api/events`, com `priceCents` 10000 e `availableSeats` 2 |
| E07 | publicar de novo pela API | 409, continua publicado |
| E08 | abrir `/organizador/eventos/{id}`, editar preço para `150,00` e lotação para 3, publicar outro rascunho e recarregar | URL própria por evento; mudanças persistem na gestão e na vitrine |
| E09 | como B: lista, `GET`, `PUT` (válido e inválido) e `publish` no evento de A, por API e pelo endereço na interface | lista sem o evento; 404 sem dados; tela "Não encontrado"; evento inalterado |
| E10 | as mesmas rotas como P e sem sessão | 403 e 401, sem dados; na interface, "Acesso negado" e login |
| E11 | ID inexistente e malformado (`abc'`, `%00`, texto longo) como A | 404 ou 422, nunca 500 |
| E12 | marcar um evento publicado como `cancelled` direto no banco | some de `/` e `GET /api/events`; `PUT` e `publish` respondem 409 |
| E13 | criar evento com horário 23:30 e comparar gestão, vitrine e API | mesmo dia e hora em todos; `startsAt` representa 23:30 em `-03:00` |
| E14 | (P01) cadastrar com a criação de sessão falhando (ex.: renomear `sessions` numa cópia do banco) e repetir depois | nenhuma conta fica criada; a repetição dá 201 |
| E15 | (P02) cadastro com e-mail de 5000 caracteres | 422 |
| E16 | `npm run gates` | 0, com testes de validação, posse e estados dos eventos |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F02-01 | E01, E02, E03 |
| CA-F02-02 | E04, E13 |
| CA-F02-03 | E05, E06, E12 |
| CA-F02-04 | E08, E07 |
| CA-F02-05 | E09, E11 |
| CA-F02-06 | E08 |
| XF-F01-F02 | E09, E10 |

A recusa de lotação menor que as vagas ocupadas é CA-F03-07, pois só a F03 cria ocupação.
