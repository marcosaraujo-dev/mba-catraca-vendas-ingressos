# Catraca

Venda de ingressos para eventos pequenos (desafio de desenvolvimento em modo agente).

## Como rodar

Pré-requisitos: Docker com Compose v2, Git e Node.js LTS. Não é preciso `npm install` nem arquivo `.env`.

```sh
npm run up      # http://localhost:8080
npm run gates   # lint, tipos, testes e rastreabilidade
npm run down
```

Se a porta 8080 estiver ocupada, defina `CATRACA_PORT`.

## Contas de demonstração

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.dev` | `catraca123` |
| Organizador B | `organizador.b@catraca.dev` | `catraca123` |
| Participante | `participante@catraca.dev` | `catraca123` |

Participantes também podem criar a própria conta em `/cadastro`.

Chave da API de parceiros: `catraca-partner-key`. Para trocar, defina `PARTNER_API_KEY` antes de `npm run up`.

## API de parceiros

Endereço: `http://localhost:8080/api/partner`. Toda rota exige o cabeçalho `X-Api-Key`. As respostas são o JSON puro, sem o envelope da API interna.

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

## Artefatos

- [PRD](docs/PRD.md) e [arquitetura](docs/arquitetura.md)
- [Spec, plano e contrato por feature](docs/features/)
- [Prompt do avaliador](docs/avaliacao/); os relatórios ficam em `docs/features/<feature>/avaliacoes/`
- [Estado do projeto](state.json)
- [Guia para agentes](AGENTS.md)

## Andamento

Entregue até aqui: F01 (ambiente, contas, sessão, papéis e seed), F02 (eventos, vitrine e página de gestão), F03 (compra, gateway simulado e "Meus ingressos"), F04 (API de parceiros), F05 (check-in), F06 (cancelamento de evento) e F07 (painel do evento). O estado de cada feature está em `state.json`.

PRs da wave paralela (W4): [F04, API de parceiros](https://github.com/marcosaraujo-dev/mba-catraca-vendas-ingressos/pull/5) e [F05, check-in](https://github.com/marcosaraujo-dev/mba-catraca-vendas-ingressos/pull/4).
