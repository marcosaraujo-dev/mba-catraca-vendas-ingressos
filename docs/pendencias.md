# Pendências

Defeitos conhecidos, fora dos contratos aprovados, a corrigir em branch posterior.

| ID | Origem | Severidade | Descrição | Quando |
|---|---|---|---|---|
| P01 | F01, relatório 02 | média | Cadastro não é atômico: se a criação da sessão falha, o signup responde 500 mas a conta fica criada. | resolvida em `add9826` (F02) |
| P02 | F01, relatório 02 | baixa | E-mail sem tamanho máximo: cerca de 5.000 caracteres responde 500 em vez de 422. | resolvida em `add9826` (F02) |
| P03 | F02, relatório 01 | baixa | Corpo ilegível (JSON quebrado, XML, grande demais) é respondido antes de sessão e posse: 422, 415 ou 413 em vez de 401, 403 ou 404. Não vaza dados. | antes da entrega |
| P04 | F02, relatório 01 | baixa | `/organizador/eventos/%00` no navegador mostra JSON cru em vez de "Não encontrado". | antes da entrega |

## Notas para as próximas waves

- **Processo:** cada implementador trabalha em worktree fora da pasta principal, com `CATRACA_PROJECT` e `CATRACA_PORT` próprios; a pasta principal fica na `main`.
- **F02:** o contrato inclui P01 e P02 como itens; lotação e preço acima do limite de `integer` respondem 422; XF-F01-F02 verificado também por chamada direta à API interna; data com fuso explícito testada com o container em UTC.
- **F03:** criar já os cinco status do ingresso e a coluna de check-in, para F04 e F05 não precisarem de migration na wave paralela.
- **W4, após os dois merges:** conferir na `main` que um check-in feito na tela aparece como `checkedIn: true` na API de parceiros, e incluir a checagem no fluxo final.
- **W4, o que a F03 provê:** a compra é `services.tickets.purchase(...)`, com o cartão validado por `cardNumberSchema` (`tickets/card.ts`); `findById` e `findByCode` são funções de `tickets/tickets.repository.ts` e aceitam `Db` ou `Tx`. A tabela `tickets` já tem os status e `checked_in_at`: nenhuma das duas features precisa de migration.
