# Pendências

Defeitos conhecidos, fora dos contratos aprovados, a corrigir em branch posterior.

| ID | Origem | Severidade | Descrição | Quando |
|---|---|---|---|---|
| P01 | F01, relatório 02 | média | Cadastro não é atômico: se a criação da sessão falha, o signup responde 500 mas a conta fica criada. | resolvida em `add9826` (F02) |
| P02 | F01, relatório 02 | baixa | E-mail sem tamanho máximo: cerca de 5.000 caracteres responde 500 em vez de 422. | resolvida em `add9826` (F02) |
| P03 | F02, relatório 01; F05, relatório 01; F06, relatório 01 | baixa | Na API interna (edição de evento, check-in, cancelamento), corpo ilegível (JSON quebrado, XML, grande demais) é respondido antes de sessão e posse: 422, 415 ou 413 em vez de 401, 403 ou 404. Não vaza dados. A API de parceiros não tem o problema. | resolvida em `9662fc2` |
| P04 | F02, relatório 01 | baixa | `/organizador/eventos/%00` no navegador mostra JSON cru em vez de "Não encontrado". | resolvida em `9662fc2` |
| P05 | F06, relatório 01 (D01) | baixa | Na vitrine aberta antes do cancelamento, a compra é recusada com "Recurso não encontrado." e a página não recarrega: o evento continua listado com o botão "Comprar". | resolvida em `9662fc2` |
| P06 | F06, relatório 01 (D02) | baixa | "Publicar" em aba desatualizada de evento já cancelado responde "Só um rascunho pode ser publicado.", sem citar o cancelamento. | resolvida em `9662fc2` |
| P07 | Verificação 02 das pendências (O01) | muito baixa | Com o prefixo codificado, endereço com byte NUL que não casa com rota nenhuma (ex.: `/%61pi/inexistente?x=%00`) responde o HTML da aplicação, como já acontece sem o NUL. Nada é exposto. | resolvida em `2c29f31` |
| P08 | Verificação 02 das pendências (O02) | muito baixa | Com o prefixo codificado (`/%61pi/...`), o cookie de sessão é ignorado e a resposta é 401. Anterior a estas correções; nenhum cliente do produto monta a URL assim. | resolvida em `2c29f31` |

## Notas para as próximas waves

- **Processo:** cada implementador trabalha em worktree fora da pasta principal, com `CATRACA_PROJECT` e `CATRACA_PORT` próprios; a pasta principal fica na `main`.
- **F02:** o contrato inclui P01 e P02 como itens; lotação e preço acima do limite de `integer` respondem 422; XF-F01-F02 verificado também por chamada direta à API interna; data com fuso explícito testada com o container em UTC.
- **F03:** criar já os cinco status do ingresso e a coluna de check-in, para F04 e F05 não precisarem de migration na wave paralela.
- **Fluxo final:** incluir a checagem de que um check-in feito na tela aparece como `checkedIn: true` na API de parceiros (já conferida na `main` após a W4, em `de6bed9`).
- **W6 (F07):** a seção de check-in não recarrega o painel; o painel atualiza ao recarregar a página (suficiente pelo brief). Em evento cancelado não sobra ingresso `pending` nem `confirmed`; `refunded` preserva `checked_in_at`, então check-ins contam só entre os `confirmed`. A F07 precisa tornar observável o zero de vagas do evento cancelado (lacuna apontada no relatório da F06 para CA-F06-04).
