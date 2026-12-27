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

Entregue até aqui: F01 (ambiente, contas, sessão, papéis e seed), F02 (eventos, vitrine e página de gestão) e F03 (compra, gateway simulado e "Meus ingressos"). O estado de cada feature está em `state.json`.
