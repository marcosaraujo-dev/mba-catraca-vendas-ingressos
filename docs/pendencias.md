# Pendências

Defeitos conhecidos, fora dos contratos aprovados, a corrigir em branch posterior.

| ID | Origem | Severidade | Descrição | Quando |
|---|---|---|---|---|
| P01 | F01, relatório 02 | média | Cadastro não é atômico: se a criação da sessão falha, o signup responde 500 mas a conta fica criada. | resolvida em `add9826` (F02) |
| P02 | F01, relatório 02 | baixa | E-mail sem tamanho máximo: cerca de 5.000 caracteres responde 500 em vez de 422. | resolvida em `add9826` (F02) |
| P03 | F02, relatório 01; F05, relatório 01 | baixa | Na API interna (edição de evento, check-in), corpo ilegível (JSON quebrado, XML, grande demais) é respondido antes de sessão e posse: 422, 415 ou 413 em vez de 401, 403 ou 404. Não vaza dados. A API de parceiros não tem o problema. | antes da entrega |
| P04 | F02, relatório 01 | baixa | `/organizador/eventos/%00` no navegador mostra JSON cru em vez de "Não encontrado". | antes da entrega |

## Notas para as próximas waves

- **Processo:** cada implementador trabalha em worktree fora da pasta principal, com `CATRACA_PROJECT` e `CATRACA_PORT` próprios; a pasta principal fica na `main`.
- **F02:** o contrato inclui P01 e P02 como itens; lotação e preço acima do limite de `integer` respondem 422; XF-F01-F02 verificado também por chamada direta à API interna; data com fuso explícito testada com o container em UTC.
- **F03:** criar já os cinco status do ingresso e a coluna de check-in, para F04 e F05 não precisarem de migration na wave paralela.
- **Fluxo final:** incluir a checagem de que um check-in feito na tela aparece como `checkedIn: true` na API de parceiros (já conferida na `main` após a W4, em `de6bed9`).
- **W5 (F06):** a API de parceiros e o check-in já tratam evento `cancelled` e ingressos `cancelled`/`refunded`; a F06 só precisa gravar esses estados, na mesma transação e depois do `lockEvent`. A tela de check-in mantém o campo em evento cancelado.
- **W6 (F07):** a seção de check-in não recarrega o painel; o painel atualiza ao recarregar a página (suficiente pelo brief).
