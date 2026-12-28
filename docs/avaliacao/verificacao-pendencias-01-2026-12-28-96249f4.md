# Verificação independente das pendências P03 a P06 (rodada 01)

- **Data:** 2026-12-28
- **Commit verificado:** `96249f4` (correção em `9662fc2`), branch `fix/pendencias`
- **Base de comparação:** `3e614db` (`main`, antes da correção)
- **Ferramenta:** Claude Code (subagente verificador, sem contexto da implementação)
- **Modelo:** Claude Sonnet 5.6 (`claude-sonnet-5-6`)

## Ambiente

- Clone limpo em pasta nova, `npm run up` sem `npm install` no host, com `CATRACA_PROJECT=catraca-verif-pend` e `CATRACA_PORT=8303`: saída 0 e `GET /api/health` 200.
- `npm run gates` com o produto no ar: saída 0. API: 12 arquivos, 160 testes; web: 6 arquivos, 52 testes; `Rastreabilidade: OK.`
- HTTP: script Node no host e `curl`, contra o produto real. Telas: Chromium do Playwright 1.66.1 em container, com scripts fora do repositório.
- Para atribuir anomalias, a base `3e614db` subiu em outro clone (`catraca-verif-pend-base`, porta 8304).
- Corpos acima do limite: a matriz definitiva rodou dentro do container do app (`docker exec`, `127.0.0.1:8080`), sem o encaminhamento de porta do Docker Desktop (ver O01), com 10 tentativas por caso, nas duas versões. O check-in de ingresso confirmado, a ordem na compra de parceiro e o reuso de conexão também foram medidos dentro do container.

## Veredito por pendência

| Pendência | Veredito | Evidência |
|---|---|---|
| P03 | APROVADO | Em `PUT` do evento, `publish`, `checkins` e `cancel`, com JSON quebrado, XML, 2 MB, schema inválido, NUL no corpo, vazio, `text/plain` e sem `Content-Type`: sem sessão 401, participante 403, organizador B 404, dono em ID inexistente 404; o dono recebe 422, 415 ou 413 conforme o corpo. Corpo de 2 MB e de 20 MB, 10 tentativas por rota: organizador B 404 (10/10), ID inexistente 404 (10/10), dono 413 (10/10); na base, os três recebiam 413. O evento ficou igual depois das recusas. Criação e compra: 401 e 403 antes do erro de corpo. Para o dono, `publish` e `cancel` com schema inválido, corpo vazio e `text/plain` não foram executados, porque a ação seria aceita. |
| P04 | APROVADO | No navegador, organizador em `/organizador/eventos/%00` e `/a%00b`: "Não encontrado". Participante: "Acesso negado". Deslogado: vai ao login e, depois de entrar, volta ao endereço e vê "Não encontrado", também após recarregar. `/?q=%00` mostra a vitrine. `/api/...%00` continua respondendo 422 em JSON. Ressalva: a correção introduziu a regressão D01. |
| P05 | APROVADO | Vitrine aberta, evento cancelado por outra sessão, "Comprar": 404, aviso `O evento "Vitrine Cancelado" não está mais à venda.`, evento fora da lista e o outro intacto. Na compra seguinte o aviso some e a compra é registrada. |
| P06 | APROVADO | Aba no rascunho, evento publicado e cancelado por fora, "Publicar": 409, mensagem na tela `Este evento foi cancelado e não pode ser publicado.`, sem o botão "Publicar", status "Cancelado". |

## Regressões procuradas

| Área | Resultado |
|---|---|
| Ordem 401/403/404/422 na API interna (`/api/organizer/me`, lista, evento, painel, criação, compra) | sem diferença em relação ao esperado |
| Caminho feliz: editar, publicar, comprar, cancelar | 200/201 |
| Check-in de ingresso confirmado, lido duas vezes | `granted` ("Entrada liberada") e depois `already_used` |
| `publish` repetido | 409 `Só um rascunho pode ser publicado.` (mantido), na API e na tela |
| `publish` alheio, inclusive de evento cancelado | 404 |
| API de parceiros sem chave e com chave errada, com todos os corpos acima | 401 `unauthorized` |
| API de parceiros com chave: corpo inválido, `%00` em ingresso e em consulta | 422 `invalid_request`, 404 `ticket_not_found`, 422 (exceto o caso D01; para corpo grande, ver O01) |
| Ordem na compra de parceiro (401, 422, 404, 409) | inexistente: 422 com corpo inválido, 404 com válido; `%00` no ID: 404 com válido, 422 com inválido ou quebrado; compra 202; esgotado 409, ou 422 com corpo inválido; `GET /api/partner/events` 200 |
| Vitrine esgotada com página desatualizada (vaga tomada por fora) | 409, "Ingressos esgotados" uma única vez, sem botão "Comprar", sem aviso de saída de venda |
| Cartão inválido na vitrine | mensagem de validação; o evento continua listado e não há aviso de saída |
| Recusa sem ler o corpo (401/403 com 2 MB e 20 MB) em conexão keep-alive | a requisição seguinte reutiliza a conexão (`reusedSocket`) e responde 200 |
| Telas: salvar, check-in, cancelar, "Acesso negado", login, "Não encontrado", "Meus ingressos", vitrine | funcionam; nenhum erro de página no navegador |

## Defeitos observados

### D01 (baixa, causado pela correção, ligado à P04)

`GET` com o prefixo `/api` codificado em percentual e byte NUL em parâmetro ou consulta agora devolve o HTML da aplicação com status 200.

| Requisição (com `X-Api-Key` válida) | `3e614db` | `96249f4` |
|---|---|---|
| `GET /%61pi/partner/tickets/%00` | 404 `application/json` (`ticket_not_found`) | 200 `text/html` |
| `GET /%61pi/events?x=%00` | 422 `application/json` | 200 `text/html` |

Causa provável: o novo ramo em `apps/api/src/app.ts` decide que é "tela" por `!isApiUrl(request.url)`, sobre a URL crua, enquanto o roteador decodifica `%61` e entrega a requisição à rota da API. Os endereços normais (`/api/...`) não são afetados, e é improvável que um cliente real codifique o prefixo. Nada é vazado.

### Observações (não causadas pela correção, não bloqueiam)

- **O01 (ambiente):** pela porta publicada no host (Windows, Docker Desktop), requisições com corpo acima do limite muitas vezes ficam sem resposta. Acontece nas duas versões: na edição e na criação de evento pelo dono, 13 de 40 tentativas sem resposta em `96249f4` e 14 de 40 em `3e614db`. Com o organizador B em `96249f4`, 20 MB, foram 40 de 40 sem resposta (a base não foi medida assim). Depois das séries de 20 MB, `GET /api/health` pelo host deixou de responder nas portas 8303 e 8304 (nesta, mesmo após recriar o projeto), com o healthcheck interno em 200. Dentro do container todas as respostas chegam (ver P03), então a falha não é atribuída à correção. A causa exata não foi determinada. Na API de parceiros, com 20 MB, houve `EPIPE` no cliente em 2 de 10 tentativas (base: 1 de 10); as demais deram 422.
- **O02:** `HEAD /organizador/eventos/%00` responde 422, como antes.
- **O03:** `GET /organizador/eventos/%` (URL mal codificada) responde 404 em JSON, como antes.

## Limpeza

Os dois projetos Compose desta verificação foram derrubados e seus volumes removidos. A lista de containers ao final é igual à inicial.

## Veredito final

**APROVADO.** O comportamento descrito em P03, P04, P05 e P06 não ocorre mais e os gates passam. Ressalva: há uma regressão de severidade baixa (D01), restrita a URLs com o prefixo `/api` codificado, a corrigir ou registrar como pendência a critério do responsável.
