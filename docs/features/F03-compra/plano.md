# F03 — Compra, gateway e Meus ingressos: plano

1. Schema e migration de `tickets` e `gateway_jobs`.
2. `countOccupiedSeats` com ingressos reais; testes de vitrine e de redução de lotação sem mock.
3. Serviço e rota de compra, com testes de validação, ordem dos erros e rajada de 30 em lotação 5 repetida.
4. Processador do gateway, com testes das transições, do job de ingresso que já não está pendente e da retomada por outra instância da aplicação.
5. "Meus ingressos" na API, com teste de isolamento entre participantes.
6. Web: compra na vitrine e página "Meus ingressos", com testes.
7. Atualizar `AGENTS.md` (compra, leituras de ingresso, processador) e `README.md` e rodar os gates.
