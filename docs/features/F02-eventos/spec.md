# F02 — Eventos, vitrine e página de gestão: spec

PRD: seção F02 e XF-F01-F02. Base técnica: [`docs/arquitetura.md`](../../arquitetura.md).

## Escopo

Evento (criar, editar, publicar), vitrine, lista do organizador e página de gestão. Fora: compra e ingressos (F03), check-in (F05), ação de cancelar (F06), painel (F07). Inclui as pendências P01 e P02 de [`docs/pendencias.md`](../../pendencias.md).

## Provê

- Tabela de eventos com os estados `draft`, `published` e `cancelled` (o último sem ação nesta feature).
- `lockEvent(tx, eventId)`: `SELECT ... FOR UPDATE` na linha do evento. Toda mutação usa este helper.
- Ponto único de contagem de vagas ocupadas, que nesta feature devolve 0 e que a F03 implementa. A edição já o usa, dentro da transação e depois do lock, para recusar lotação menor que as vagas ocupadas; a listagem pública já o usa para `availableSeats`.
- Consulta única de "eventos à venda" (publicados e não cancelados), reutilizada pela vitrine e depois pela F04.
- Página de gestão composta por seções, uma por arquivo, com os espaços de F05, F06 e F07 já montados e vazios. A vitrine monta, em cada evento, um espaço vazio para a compra (F03).

## Modelo

`events(id evt_, organizer_id -> users, name, venue, starts_at timestamptz, capacity integer, price_cents integer, status, created_at, updated_at)`, com índice em `organizer_id` e em `(status, starts_at)`.

## Regras

| Campo | Regra |
|---|---|
| nome, local | obrigatórios, sem espaços nas pontas, até 200 caracteres |
| lotação | inteiro de 1 a 1000000 |
| preço | inteiro em centavos de 1 a 100000000 |
| início | ISO 8601 com deslocamento, data válida, no futuro ao criar e ao editar |

- Todo evento nasce `draft`; o cliente não escolhe o status.
- Publicar só a partir de `draft`, e somente com início no futuro. Publicar publicado responde 409. Não há volta a rascunho.
- Evento `cancelled` não é editado nem publicado (409).
- Evento publicado cuja data passou continua à venda: R02 não prevê outra condição.
- Valores fora dos limites respondem 422 com todos os erros, nunca 500.

## API

| Rota | Quem | Comportamento |
|---|---|---|
| `GET /api/events` | público | eventos à venda, por data: `id,name,venue,startsAt,priceCents,availableSeats` |
| `GET /api/organizer/events` | organizador | só os próprios, com `status` |
| `POST /api/organizer/events` | organizador | `{name,venue,startsAt,capacity,priceCents}`: 201 |
| `GET /api/organizer/events/:id` | dono | detalhes |
| `PUT /api/organizer/events/:id` | dono | mesmos campos: 200, 422 ou 409 |
| `POST /api/organizer/events/:id/publish` | dono | 200 ou 409 |

Evento de outro organizador, inexistente ou com ID malformado: 404 idêntico, sem dados, inclusive em `PUT` com corpo inválido (a posse é verificada antes da validação).

## Web

- `/`: eventos à venda com nome, data e hora, local e preço.
- `/organizador/eventos`: lista própria com status e formulário de criação.
- `/organizador/eventos/:id`: página de gestão com edição e botão "Publicar". 404 mostra "Não encontrado".
- Formulário com campos separados de data, hora e preço em reais (aceita `100`, `100,00` e `1.234,50`). Datas em `America/Sao_Paulo` (deslocamento `-03:00`), independente do fuso do navegador e do container. Valores exibidos como `R$ 100,00`, com espaço comum.
- Erros de validação aparecem todos de uma vez.

## Pendências incluídas

- P01: cadastro atômico (usuário e sessão na mesma transação).
- P02: e-mail com no máximo 254 caracteres (422).
