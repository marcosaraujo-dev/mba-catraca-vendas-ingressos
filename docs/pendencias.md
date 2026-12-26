# Pendências

Defeitos conhecidos, fora dos contratos aprovados, a corrigir em branch posterior.

| ID | Origem | Severidade | Descrição | Quando |
|---|---|---|---|---|
| P01 | F01, relatório 02 | média | Cadastro não é atômico: se a criação da sessão falha, o signup responde 500 mas a conta fica criada. | W2 |
| P02 | F01, relatório 02 | baixa | E-mail sem tamanho máximo: cerca de 5.000 caracteres responde 500 em vez de 422. | W2 |
