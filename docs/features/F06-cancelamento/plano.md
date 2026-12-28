# F06 — Cancelamento de evento: plano

1. Módulo `cancellation` com repositório, serviço e rota; registro em `modules/index.ts`.
2. Testes de integração sobre PostgreSQL real: estados, posse, ingressos de cada status, resposta tardia do gateway e rodadas repetidas de cancelamento simultâneo a compra, a `processDue` e a check-in.
3. `CancellationSection` com testes; limpeza das mensagens antigas das seções de detalhes e de check-in.
4. Atualizar `AGENTS.md` e rodar os gates.
