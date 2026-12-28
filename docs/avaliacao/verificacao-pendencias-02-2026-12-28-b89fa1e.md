# Verificação independente das pendências (rodada 02: D01 e P04)

- **Data:** 2026-12-28
- **Commit verificado:** `b89fa1e`, branch `fix/pendencias`
- **Base de comparação:** `3e614db` (`main`)
- **Ferramenta:** Claude Code (subagente verificador, sem contexto da implementação)
- **Modelo:** Claude Sonnet 5.6 (`claude-sonnet-5-6`)

## Ambiente

- Clone limpo, `npm run up` sem `npm install` no host (`catraca-verif-d01`, porta 8305): saída 0 e `GET /api/health` 200.
- A base subiu em outro clone (`catraca-verif-d01-base`, porta 8306).
- HTTP com `http.request` do Node e `curl --path-as-is` (caminho enviado sem normalização). Telas no Chromium do Playwright 1.66.1 em container, com scripts fora do repositório.

## Veredito por item

| Item | Veredito | Evidência |
|---|---|---|
| D01 | APROVADO | Com chave de parceiro, `/%61pi/partner/tickets/%00` responde 404 JSON `ticket_not_found` e `/%61pi/events?x=%00` responde 422 JSON. O mesmo com `/ap%69` e `/%61%70%69`, com NUL no meio do parâmetro e em `partner/events?x=%00` e `partner/tickets/x?q=%00`, iguais a `/api`. Sem chave: 401. Ver O01 e O02. |
| P04 (navegador) | APROVADO | Organizador em `/organizador/eventos/%00` e `/a%00b`: "Não encontrado", também após recarregar. Deslogado: vai a `/entrar` e, depois do login, volta ao endereço e vê "Não encontrado". Participante: "Acesso negado". `/?q=%00` mostra a vitrine. |
| Rotas `/api` com byte NUL | APROVADO | Parâmetro e consulta: 422 (parceiro em ingresso inexistente: 404 `ticket_not_found`), com a ordem 401/403 antes do 422 nas rotas protegidas do organizador. Corpo com NUL em cadastro, criação de evento e compra de parceiro: 422. Rota inexistente com NUL: 422. |
| Carregamento das telas | APROVADO | Vitrine (vazia e com evento), login, "Meus ingressos", lista de eventos (vazia e com evento), gestão do evento e rota inexistente. Nos fluxos do script principal: nenhum erro de página, nenhuma requisição falha e nenhum asset com status de erro. |
| Gates | APROVADO | `npm run gates`: saída 0. API: 161 testes; web: 52 testes; `Rastreabilidade: OK.` |

## Defeitos observados

Nenhum defeito bloqueante.

## Observações

- **O01 (baixa, vem da correção da P04, não de `b89fa1e`):** em endereço com o prefixo codificado que **não corresponde a rota nenhuma** e tem NUL (`/%61pi/inexistente/%00`, `/%61pi/inexistente?x=%00`, `/%61pi/me/tickets?x=%00`), a resposta é 200 `text/html`; em `3e614db` era 422 JSON. Sem o NUL, as duas versões já respondem 200 `text/html`, ou seja, esse endereço sempre foi tratado como tela. As rotas de API existentes testadas não são afetadas e nada é vazado.
- **O02 (preexistente):** com o prefixo codificado, o cookie de sessão é ignorado. `GET /%61pi/organizer/me` como organizador responde 401 nas duas versões, contra 200 em `/api/organizer/me`. Falha para o lado restritivo.

## Não executado

Corpos acima do limite, `HEAD` com NUL e URL mal codificada (observações da rodada 01, fora deste escopo).

## Limpeza

Os dois projetos Compose desta verificação foram derrubados e seus volumes removidos.

## Veredito final

**APROVADO.** As requisições do D01 voltaram a responder JSON, a P04 continua resolvida no navegador e não houve regressão nas rotas `/api` com byte NUL nem no carregamento das telas. Fica a observação O01, a registrar ou corrigir a critério do responsável.
