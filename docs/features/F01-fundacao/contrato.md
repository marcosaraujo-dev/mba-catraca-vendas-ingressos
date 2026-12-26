# F01 — Fundação: contrato

## Pré-requisitos

Docker com Compose v2, Git, Node.js LTS. Clone limpo do commit avaliado em pasta nova. Sem `npm install`, sem `.env`. Se a porta 8080 estiver ocupada, exportar `CATRACA_PORT`; `BASE=http://localhost:${CATRACA_PORT:-8080}`. Usar `CATRACA_PROJECT` próprio para não colidir com outras execuções. Contas da seed em [`spec.md`](spec.md#seed).

## Itens

| Item | Verificação | Esperado |
|---|---|---|
| C01 | `npm run up` no clone limpo | termina com 0; `curl $BASE/api/health` dá 200 e `$BASE/` entrega a aplicação |
| C02 | login por `POST $BASE/api/auth/login` das três contas | 200; `me` mostra o papel `organizer`, `organizer`, `participant` |
| C03 | `npm run down`, depois `docker ps` e `curl $BASE/api/health` | nenhum container do projeto; porta sem resposta |
| C04 | `npm run up` de novo | 0; seed não duplica usuários; login continua funcionando |
| C05 | `npm run gates` com o produto no ar | 0; executa lint, typecheck, testes e rastreabilidade; `docker ps` igual ao de antes |
| C06 | tornar um teste falho (cópia descartável) e rodar `npm run gates` | código diferente de 0 e nenhum container de gates sobrando |
| C07 | cadastro pela interface, sair, entrar de novo | funciona; reenviar o mesmo e-mail com outra caixa é rejeitado com mensagem |
| C08 | `POST /api/auth/signup` sem campos; e com `"role":"organizer"` | 422 com todos os erros; a conta criada é `participant` |
| C09 | `GET /api/organizer/me` sem sessão, como participante, como organizador | 401, 403, 200 |
| C10 | abrir `/organizador/eventos` deslogado, como participante e como organizador | login, "Acesso negado", casca da área |
| C11 | logout e reutilizar o cookie antigo em `/api/auth/me` | 401 |
| C12 | ler `AGENTS.md` e `CLAUDE.md` | comandos de subir, derrubar e gates, mapa dos artefatos; `CLAUDE.md` aponta para `AGENTS.md` |
| C13 | `docker compose -p $CATRACA_PROJECT ps` e portas publicadas | só a porta do app; banco sem porta |
| C14 | remover, em cópia descartável, um XF da F01 ou uma regra do PRD e rodar os gates | rastreabilidade falha e diz o que falta |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F01-01 | C01, C02, C13 |
| CA-F01-02 | C03, C04 |
| CA-F01-03 | C05, C06, C14 |
| CA-F01-04 | C07, C08 |
| CA-F01-05 | C02, C08 |
| CA-F01-06 | C09, C10, C11 |
| CA-F01-07 | C12 |
