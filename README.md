# Catraca

Venda de ingressos para eventos pequenos (desafio de desenvolvimento em modo agente). O enunciado está em [`desafio/desafio.md`](desafio/desafio.md).

## Como rodar

Pré-requisitos: Docker com Compose v2, Git e Node.js LTS, em Linux ou macOS (no Windows, WSL). Não é preciso `npm install` nem arquivo `.env`.

| Ação | Comando |
|---|---|
| Subir o produto, com migrations e seed | `npm run up` |
| Derrubar (o banco é preservado) | `npm run down` |
| Gates: lint, tipos, testes e rastreabilidade | `npm run gates` |

Se a porta 8080 estiver ocupada, defina `CATRACA_PORT`. `CATRACA_PROJECT` troca o nome do projeto no Compose.

## Endereços

| O quê | Onde |
|---|---|
| Produto (`$WEB`) | `http://localhost:8080` |
| API de parceiros (`$API`) | `http://localhost:8080` (rotas em `/api/partner`) |

## Credenciais

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.dev` | `catraca123` |
| Organizador B | `organizador.b@catraca.dev` | `catraca123` |
| Participante | `participante@catraca.dev` | `catraca123` |

Participantes também podem criar a própria conta em `/cadastro`.

Chave da API de parceiros (`$KEY`): `catraca-partner-key`. Para trocar, defina `PARTNER_API_KEY` antes de `npm run up`.

## API de parceiros

Toda rota exige o cabeçalho `X-Api-Key`. As respostas são o JSON puro, sem o envelope da API interna.

Os exemplos compram no primeiro evento com vaga da listagem: publique antes um evento na página de gestão.

```sh
API=http://localhost:8080
KEY=catraca-partner-key

# Eventos à venda
curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events"

# Compra de um ingresso (202)
EVENT_ID=$(curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events" | node -pe "JSON.parse(require('fs').readFileSync(0,'utf8')).find((e) => e.availableSeats > 0).id")
TICKET_ID=$(curl -s -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"buyerEmail":"ana@example.com","cardNumber":"4000000000000001"}' \
  "$API/api/partner/events/$EVENT_ID/purchases" | node -pe "JSON.parse(require('fs').readFileSync(0,'utf8')).ticketId")

# Consulta do ingresso
curl -s -H "X-Api-Key: $KEY" "$API/api/partner/tickets/$TICKET_ID"
```

| Status | `error` | Quando |
|---|---|---|
| 401 | `unauthorized` | chave ausente ou inválida |
| 422 | `invalid_request` | corpo ausente ou inválido |
| 404 | `event_not_available` | evento inexistente ou fora de venda |
| 409 | `sold_out` | sem vaga |
| 404 | `ticket_not_found` | ingresso inexistente |
| 500 | `internal_error` | falha inesperada |

## Cartões de teste

O gateway é simulado. Use 16 dígitos; os quatro últimos decidem a resposta (ex.: `4000000000000001`).

| Final | Resultado | Resposta |
|---|---|---|
| `0001` | aprovado | 2 a 4 s |
| `0003` | aprovado | 31 a 39 s |
| `0004` | recusado | 31 a 39 s |
| qualquer outro | recusado | 2 a 4 s |

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| PRD: features, grafo, waves e critérios | [`docs/PRD.md`](docs/PRD.md) |
| Arquitetura compartilhada | [`docs/arquitetura.md`](docs/arquitetura.md) |
| Estado do projeto | [`state.json`](state.json) |
| Guia para agentes | [`AGENTS.md`](AGENTS.md) |
| Prompt do avaliador | [`docs/avaliacao/prompt-avaliador.md`](docs/avaliacao/prompt-avaliador.md) |
| Pendências e verificação das correções | [`docs/pendencias.md`](docs/pendencias.md), [01](docs/avaliacao/verificacao-pendencias-01-2026-12-28-96249f4.md) · [02](docs/avaliacao/verificacao-pendencias-02-2026-12-28-b89fa1e.md) |

| Feature | Spec, plano e contrato | Relatórios |
|---|---|---|
| F01 Fundação | [spec](docs/features/F01-fundacao/spec.md) · [plano](docs/features/F01-fundacao/plano.md) · [contrato](docs/features/F01-fundacao/contrato.md) | [01](docs/features/F01-fundacao/avaliacoes/01-2026-12-26-276e6cc.md) · [02](docs/features/F01-fundacao/avaliacoes/02-2026-12-26-0c4a03a.md) |
| F02 Eventos | [spec](docs/features/F02-eventos/spec.md) · [plano](docs/features/F02-eventos/plano.md) · [contrato](docs/features/F02-eventos/contrato.md) | [01](docs/features/F02-eventos/avaliacoes/01-2026-12-26-bb18746.md) |
| F03 Compra | [spec](docs/features/F03-compra/spec.md) · [plano](docs/features/F03-compra/plano.md) · [contrato](docs/features/F03-compra/contrato.md) | [01](docs/features/F03-compra/avaliacoes/01-2026-12-27-a4eb4e7.md) |
| F04 API de parceiros | [spec](docs/features/F04-parceiros/spec.md) · [plano](docs/features/F04-parceiros/plano.md) · [contrato](docs/features/F04-parceiros/contrato.md) | [01](docs/features/F04-parceiros/avaliacoes/01-2026-12-27-1892627.md) |
| F05 Check-in | [spec](docs/features/F05-checkin/spec.md) · [plano](docs/features/F05-checkin/plano.md) · [contrato](docs/features/F05-checkin/contrato.md) | [01](docs/features/F05-checkin/avaliacoes/01-2026-12-27-1fba905.md) |
| F06 Cancelamento | [spec](docs/features/F06-cancelamento/spec.md) · [plano](docs/features/F06-cancelamento/plano.md) · [contrato](docs/features/F06-cancelamento/contrato.md) | [01](docs/features/F06-cancelamento/avaliacoes/01-2026-12-28-42a4ef6.md) |
| F07 Painel | [spec](docs/features/F07-painel/spec.md) · [plano](docs/features/F07-painel/plano.md) · [contrato](docs/features/F07-painel/contrato.md) | [01](docs/features/F07-painel/avaliacoes/01-2026-12-28-edcec73.md) |

### PRs da wave paralela (W4)

F04 e F05 foram implementadas ao mesmo tempo, em branches e worktrees separadas:

- [PR #5, F04: API de parceiros](https://github.com/marcosaraujo-dev/mba-catraca-vendas-ingressos/pull/5)
- [PR #4, F05: check-in](https://github.com/marcosaraujo-dev/mba-catraca-vendas-ingressos/pull/4)

## Decisões

### Stack

TypeScript nas duas pontas: Fastify, Zod, Drizzle e PostgreSQL na API; React e Vite na web; Vitest nos testes; Docker Compose para o ambiente.

- Uma linguagem só, com tipos estritos, reduz o que cada agente precisa saber para mexer em uma feature alheia.
- O PostgreSQL oferece o bloqueio de linha que a R07 exige, e os testes de concorrência rodam contra ele, não contra um substituto.
- Um único container serve a web, a API interna e a API de parceiros. O host só precisa de Docker, Git e Node.js.

### R07 sob concorrência

Toda mutação de evento ou de ingresso (compra, resposta do gateway, edição, check-in e cancelamento) abre uma transação e faz `SELECT ... FOR UPDATE` na linha do evento antes de tocar nos ingressos. As vagas ocupadas são contadas depois do lock, em um statement separado, em `READ COMMITTED`: quem espera o lock enxerga a venda de quem o soltou. Compras do mesmo evento passam uma de cada vez; eventos diferentes não se bloqueiam.

Não há contador de vagas: o número sai sempre dos ingressos, então não existe valor para dessincronizar.

Como se prova: testes de integração disparam compras simultâneas em várias rodadas sobre PostgreSQL real, e as avaliações repetiram a rajada de 30 compras em lotação 5 contra o produto no ar (5 respostas 202 e 25 respostas 409).

### Gateway assíncrono

- A compra grava, na mesma transação, o ingresso `pending` e um job em `gateway_jobs` com o resultado já decidido e o horário da resposta. A requisição responde em seguida.
- Um processador no próprio serviço lê os jobs vencidos a cada meio segundo, trava o evento e só altera ingresso ainda `pending`. Por isso uma resposta que chega depois do cancelamento não muda nada.
- Como o job está no banco, a resposta sobrevive a um reinício do serviço.
- O número do cartão não é armazenado nem logado. O atraso só é acelerado nos testes; o modo padrão segue a tabela acima.

### Isolamento do avaliador

- Cada feature foi avaliada por um subagente novo, de contexto vazio, que não recebeu nada da conversa do implementador: apenas o [prompt do avaliador](docs/avaliacao/prompt-avaliador.md) preenchido.
- O avaliador trabalha em um clone limpo do commit avaliado, com projeto Compose e porta próprios, e executa cada item do contrato (telas em um navegador em container).
- Não altera código, contrato nem relatórios antigos. Cada avaliação gera um arquivo novo, commitado uma única vez.
- Spec, plano e contrato entram na `main` antes do código, para o critério não se ajustar ao que foi feito. Houve uma exceção, o item T13 da F07: o dado do teste passava do preço máximo definido na F02 e foi corrigido durante a implementação, antes da avaliação (`132f1eb`).
