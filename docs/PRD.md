# PRD — Catraca (MVP)

Fonte: [`desafio/desafio.md`](../desafio/desafio.md). As regras `R01`–`R13` citadas aqui são as do brief. Em caso de divergência, o brief vence.

## 1. Problema

A Catraca vende ingressos para eventos pequenos (shows em bar, workshops, meetups). A primeira tentativa do MVP entregou features que funcionavam isoladas e quebravam juntas: evento cancelado deixava gente entrar, o painel somava estorno como receita e um show de 100 lugares vendeu 112 ingressos.

**Impacto:** venda acima da lotação, receita errada para o organizador e entrada indevida no evento.

## 2. Solução

Um produto web com vitrine, área do participante, área do organizador e uma API de parceiros, com um único modelo de ingresso e um único caminho de escrita para venda, resposta do gateway, check-in e cancelamento.

### 2.1 Personas e histórias

| Persona | Histórias |
|---|---|
| Visitante | Vejo a vitrine dos eventos à venda sem login. |
| Participante | Crio minha conta, entro, saio, compro um ingresso e acompanho status e código em "Meus ingressos". |
| Organizador | Entro com a conta da seed, crio, edito, publico e cancelo meus eventos, faço check-in e acompanho o painel. |
| Parceiro | Listo eventos, compro ingressos e consulto ingressos pela API, autenticado por chave. |

### 2.2 Métricas de sucesso

| Métrica | Meta |
|---|---|
| Ingressos vendidos acima da lotação | 0, em qualquer rajada concorrente |
| Passos 1–17 do Fluxo do avaliador aprovados na `main`, a partir de clone limpo | 17 de 17 |
| Confirmação de compra com cartão final 0001 | até 5 s |
| Efeito do cancelamento sobre os ingressos | até 10 s |
| Critérios deste PRD aprovados no relatório mais recente | 100% |

## 3. Glossário de status

| Rótulo na interface | Valor na API | Quando |
|---|---|---|
| pendente | `pending` | compra criada, aguardando o gateway |
| confirmado | `confirmed` | gateway aprovou |
| recusado | `declined` | gateway recusou |
| cancelado | `cancelled` | estava pendente quando o evento foi cancelado |
| estornado | `refunded` | estava confirmado quando o evento foi cancelado |

Check-in não é status: é o campo `checkedIn`.

## 4. Decisões de produto

Pontos que o brief não fixa:

| ID | Decisão |
|---|---|
| D01 | Rotas web: `/` (vitrine), `/cadastro`, `/entrar`, `/meus-ingressos`, `/organizador/eventos`, `/organizador/eventos/:id` (página de gestão). |
| D02 | Visitante em `/organizador/*` é levado ao login; participante recebe "Acesso negado". Organizador em evento alheio recebe "Não encontrado", sem dados. |
| D03 | Só participante compra. Visitante vê "Entrar para comprar". |
| D04 | Evento publicado não volta a rascunho; rascunho não é cancelado. |
| D05 | E-mail é único e sem distinção de maiúsculas; senha com no mínimo 6 caracteres. |
| D06 | Código do ingresso: 8 caracteres maiúsculos e dígitos, único em todo o sistema. A entrada no check-in ignora espaços nas pontas e maiúsculas/minúsculas. |
| D07 | Datas são interpretadas e exibidas em `America/Sao_Paulo`. |
| D08 | Preço armazenado em centavos; exibido como `R$ 100,00`. |
| D09 | Sem vaga, a vitrine mostra "Ingressos esgotados" no lugar do botão de compra e como resposta a uma tentativa feita em página desatualizada. |

## 5. Features

| ID | Feature | Regras |
|---|---|---|
| F01 | Fundação: harness, contas, sessão, papéis e seed | R13 |
| F02 | Eventos, vitrine e página de gestão | R01, R02, R03, R04, R13 |
| F03 | Compra, gateway assíncrono e Meus ingressos | R05, R06, R07, R08, R09 |
| F04 | API de parceiros | R02, R05, R06, R07 |
| F05 | Check-in | R09, R10, R13 |
| F06 | Cancelamento de evento | R05, R10, R11 |
| F07 | Painel do evento | R12, R03, R05 |

### 5.1 Provides e Consumes

| Feature | Provê | Consome |
|---|---|---|
| F01 | Ambiente (`up`, `down`, `gates`), banco e migrations, contas, sessão, papéis `participant` e `organizer`, guardas de acesso, seed | — |
| F02 | Entidade Evento (inclusive o estado `cancelled`, ainda sem a ação de cancelar), lock por evento, regras de visibilidade e venda, vitrine, lista do organizador, página de gestão com seções e guarda de posse | F01: sessão, papel `organizer`, contas da seed |
| F03 | Entidade Ingresso, serviço de compra (vagas e preço), códigos, fila do gateway, "Meus ingressos" | F01: sessão do participante. F02: evento, lock, visibilidade |
| F04 | Três rotas `/api/partner` com chave | F02: eventos à venda. F03: serviço de compra, ingresso |
| F05 | Check-in e marca `checkedIn` | F02: página de gestão e posse. F03: ingresso e código |
| F06 | Cancelamento irreversível, estorno e cancelamento de ingressos | F02: evento e página de gestão. F03: ingressos e gateway. F04: rotas da API. F05: check-in |
| F07 | Painel com os seis números | F02: página de gestão, lotação e preço. F03: vendas da vitrine. F04: vendas da API. F05: check-ins. F06: estornos |

### 5.2 Grafo de dependências

```mermaid
graph LR
  F01 --> F02
  F01 --> F03
  F02 --> F03
  F02 --> F04
  F03 --> F04
  F02 --> F05
  F03 --> F05
  F02 --> F06
  F03 --> F06
  F04 --> F06
  F05 --> F06
  F02 --> F07
  F03 --> F07
  F04 --> F07
  F05 --> F07
  F06 --> F07
```

O grafo mostra as dependências diretas. F04 a F07 recebem sessão e papéis de F01 por meio de F02 e F03.

O estado `cancelled` do evento nasce em F02 para que F04 e F05 não precisem alterar o modelo na wave paralela. Até a W5, os casos com evento cancelado são verificados por teste de integração com dados preparados no banco; o fluxo real é coberto por XF-F04-F06 e XF-F05-F06.

A chave de parceiro pertence a F04 e tem valor padrão no Compose.

### 5.3 Waves

| Wave | Features | Execução |
|---|---|---|
| W1 | F01 | sequencial |
| W2 | F02 | sequencial |
| W3 | F03 | sequencial |
| W4 | F04, F05 | **em paralelo**, uma branch e um PR por feature |
| W5 | F06 | sequencial |
| W6 | F07 | sequencial |

## 6. Requisitos funcionais e critérios de aceite

Formato: `CA-<feature>-<n>` são critérios da feature; `XF-<provedora>-<consumidora>` são critérios cross-feature.

### F01 — Fundação

| ID | Regras | Critério |
|---|---|---|
| CA-F01-01 | — | Em um clone limpo, `npm run up` deixa o produto acessível em `http://localhost:8080`, com a seed carregada, sem outro passo e sem chave de pagamento. |
| CA-F01-02 | — | `npm run down` encerra tudo que o `up` iniciou; subir de novo funciona e a seed roda sem erro. |
| CA-F01-03 | — | `npm run gates` roda lint, verificação de tipos, testes automatizados e rastreabilidade, passa na `main` e não deixa container em execução além dos que já existiam. A rastreabilidade sempre confere regras e arestas neste PRD; o mapeamento em contrato é exigido das features iniciadas ou concluídas no `state.json` (um XF, quando a consumidora está nesse grupo), e de todas quando todas estiverem concluídas. |
| CA-F01-04 | — | Um visitante cria conta de participante (nome, e-mail, senha), sai e entra de novo; e-mail repetido é rejeitado. |
| CA-F01-05 | R13 | A seed cria os organizadores A e B e um participante, que conseguem entrar; não há cadastro de organizador pelo produto. |
| CA-F01-06 | R13 | Participante e visitante não acessam a área do organizador: F01 entrega a tela protegida `/organizador/eventos` e um endpoint interno restrito ao papel `organizer`. |
| CA-F01-07 | — | `AGENTS.md` tem os comandos de subir, derrubar e gates e o mapa dos artefatos; `CLAUDE.md` aponta para ele. |

### F02 — Eventos, vitrine e gestão

| ID | Regras | Critério |
|---|---|---|
| CA-F02-01 | R01 | O organizador cria evento com nome, data e hora, local, lotação inteira ≥ 1 e preço > 0; valores fora disso são rejeitados. |
| CA-F02-02 | R01 | Data de início no passado é rejeitada ao criar e ao editar. |
| CA-F02-03 | R02 | Todo evento nasce rascunho e fica fora da vitrine; publicado aparece nela. |
| CA-F02-04 | R04 | Cada evento tem página de gestão com URL própria, onde se edita e publica. |
| CA-F02-05 | R13 | Na área de organizador, B não vê eventos de A na lista, na página de gestão nem na API interna de gestão; o endereço direto não devolve nenhum dado do evento. |
| CA-F02-06 | R03 | Editar lotação e preço é aceito quando a lotação continua maior ou igual às vagas ocupadas. |

### F03 — Compra, gateway e Meus ingressos

| ID | Regras | Critério |
|---|---|---|
| CA-F03-01 | R06 | A compra de um ingresso pela vitrine nasce pendente, ocupa vaga e é respondida sem esperar o gateway. |
| CA-F03-02 | R08 | Cartão final 0001 confirma em até 5 s; finais 0003 e 0004 respondem entre 30 e 40 s; recusa (0002, 0004, outros) libera a vaga. |
| CA-F03-03 | R09 | Cada ingresso tem código único; "Meus ingressos" mostra evento, status e código apenas dos ingressos do próprio participante. |
| CA-F03-04 | R05, R07 | Sem vaga, a vitrine mostra "Ingressos esgotados" e a compra é recusada. |
| CA-F03-05 | R07 | Com 30 compras simultâneas em um evento de lotação 5, exatamente 5 são aceitas, em várias repetições. |
| CA-F03-06 | — | Cartão sem 16 dígitos é rejeitado antes de criar o ingresso. |
| CA-F03-07 | R03 | Reduzir a lotação abaixo das vagas ocupadas é rejeitado; mudança de preço não altera o valor de compras anteriores. |
| CA-F03-08 | R08 | A resposta do gateway é processada mesmo que o serviço reinicie entre a compra e a resposta. |

### F04 — API de parceiros

| ID | Regras | Critério |
|---|---|---|
| CA-F04-01 | R02 | `GET /api/partner/events` devolve só eventos publicados e não cancelados, com os campos do contrato fixo. |
| CA-F04-02 | R05 | `availableSeats` é a lotação menos pendentes e confirmados. |
| CA-F04-03 | R06 | `POST /api/partner/events/{eventId}/purchases` responde 202 com `ticketId`, `code` e `status` `pending`, sem esperar o gateway. |
| CA-F04-04 | R07 | Erros na ordem: 422 `invalid_request`, 404 `event_not_available`, 409 `sold_out`; 30 compras simultâneas em lotação 5 dão 5 respostas 202 e 25 respostas 409. |
| CA-F04-05 | — | `GET /api/partner/tickets/{ticketId}` devolve o ingresso de qualquer canal; inexistente responde 404 `ticket_not_found`. |
| CA-F04-06 | — | Sem `X-Api-Key` ou com chave inválida, as três rotas respondem 401 `unauthorized`, antes de qualquer outra validação. |

### F05 — Check-in

| ID | Regras | Critério |
|---|---|---|
| CA-F05-01 | R10 | Na página de gestão, um código confirmado e ainda não usado resulta em "Entrada liberada". |
| CA-F05-02 | R10 | As mensagens seguem a ordem: "Ingresso inválido para este evento", "Evento cancelado", "Ingresso não confirmado", "Ingresso já utilizado", "Entrada liberada". |
| CA-F05-03 | R09, R10 | Código inexistente ou de qualquer outro evento, inclusive do mesmo organizador, resulta em "Ingresso inválido para este evento". |
| CA-F05-04 | R10 | Duas leituras simultâneas do mesmo código liberam uma única entrada. |
| CA-F05-05 | R13 | Só o dono do evento consegue fazer check-in nele, inclusive por chamada direta à API. |

### F06 — Cancelamento

| ID | Regras | Critério |
|---|---|---|
| CA-F06-01 | R11 | Só evento publicado pode ser cancelado; o cancelamento é irreversível e o evento não pode ser editado nem republicado, mesmo a partir de página aberta antes. |
| CA-F06-02 | R11 | Em até 10 s, confirmados ficam estornados e pendentes ficam cancelados. |
| CA-F06-03 | R11 | Resposta do gateway que chega depois não altera nenhum ingresso. |
| CA-F06-04 | R05 | Evento cancelado tem zero vagas disponíveis e não aceita compras. |
| CA-F06-05 | R11 | Compra simultânea ao cancelamento não deixa ingresso pendente nem confirmado no evento cancelado. |

### F07 — Painel

| ID | Regras | Critério |
|---|---|---|
| CA-F07-01 | R12 | A página de gestão mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados conforme as definições do brief. |
| CA-F07-02 | R12, R03 | A receita soma o preço vigente em cada compra, só dos confirmados. |
| CA-F07-03 | R05 | Vagas disponíveis são lotação menos ocupadas, e zero em evento cancelado. |

## 7. Critérios cross-feature

Um por aresta do grafo.

| ID | Regras | Critério |
|---|---|---|
| XF-F01-F02 | R13 | Com as contas da seed, o evento criado por A pertence a A: na área de organizador, B, participante e visitante não recebem dados dele (a vitrine continua mostrando os publicados a todos). |
| XF-F01-F03 | R06, R09 | O participante recém-cadastrado compra e vê o ingresso em "Meus ingressos"; outro participante não o vê. |
| XF-F02-F03 | R02, R03 | Evento publicado em F02 aceita compra em F03, rascunho não aceita; a edição de preço vale só para compras seguintes e a lotação respeita as vagas ocupadas. |
| XF-F02-F04 | R02 | Evento publicado na página de gestão aparece em `GET /api/partner/events` com `priceCents` e `availableSeats` corretos; rascunho não aparece. |
| XF-F03-F04 | R05, R06, R07 | Compra pela API ocupa a mesma vaga que a da vitrine: esgotado por um canal é esgotado no outro, e a consulta da API devolve ingresso comprado na vitrine. |
| XF-F02-F05 | R04, R13 | O check-in está na página de gestão do dono do evento e não existe para outro organizador. |
| XF-F03-F05 | R09, R10 | O código mostrado em "Meus ingressos" libera a entrada depois de confirmado; pendente ou recusado resulta em "Ingresso não confirmado". |
| XF-F02-F06 | R11, R02 | O evento cancelado na página de gestão sai da vitrine e não pode mais ser editado. |
| XF-F03-F06 | R11 | Cancelar com compra lenta pendente deixa o ingresso cancelado mesmo depois da resposta do gateway, e o participante vê "cancelado" ou "estornado" em "Meus ingressos". |
| XF-F04-F06 | R11 | Após o cancelamento, o evento sai da listagem da API, a compra responde 404 `event_not_available` e a consulta devolve `refunded` ou `cancelled`. |
| XF-F05-F06 | R10, R11 | Após o cancelamento, o check-in de um ingresso do evento resulta em "Evento cancelado" (ou a mensagem substitui o campo). |
| XF-F02-F07 | R03, R12 | Aumentar a lotação na página de gestão reflete em Vagas disponíveis no painel. |
| XF-F03-F07 | R08, R12 | Compra na vitrine passa de Pendentes para Confirmados e Receita; recusa devolve a vaga sem somar receita. |
| XF-F04-F07 | R06, R12 | Compras pela API contam no painel como as da vitrine. |
| XF-F05-F07 | R10, R12 | "Entrada liberada" soma 1 em Check-ins e mantém Confirmados e Receita. |
| XF-F06-F07 | R11, R12 | Após o cancelamento, o painel mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas 0, Receita `R$ 0,00` e Estornados igual ao número de confirmados anteriores. |

## 8. Requisitos técnicos

- **Stack:** TypeScript; Fastify, Zod, Drizzle e PostgreSQL na API; React e Vite na web; Vitest nos testes.
- **Execução:** Docker Compose com os serviços `app` e `db`; a mesma origem serve web, API interna e API de parceiros (`$WEB` = `$API` = `http://localhost:8080`). Porta e nome do projeto Compose são configuráveis.
- **Host:** só Docker, Git e Node.js LTS. Linux e macOS.
- **Concorrência (R07):** toda mutação faz `SELECT ... FOR UPDATE` na linha do evento antes de tocar nos ingressos; vagas são contadas depois do lock, em statement separado.
- **Gateway:** simulado, com job persistido e horário de execução; só altera ingresso ainda `pending`. O número do cartão não é armazenado. A escala de atraso é configurável apenas nos testes.
- **Painel:** calculado a partir dos ingressos, sem contadores.
- **API de parceiros:** JSON exatamente como no brief, sem envelope.
- **Qualidade:** TypeScript estrito, zero warnings, apenas dependências gratuitas.

### Requisitos de projeto

- Spec, plano e contrato por feature, antes do código.
- Avaliação por agente de contexto vazio, diferente do implementador, com relatório novo e imutável.
- Integração na `main` com merge commit (sem squash nem rebase).
- `state.json` atualizado na `main` após cada merge.
- Sem requisitos de design visual.

## 9. Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual.
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real (recarregar a página basta).
- Suporte a múltiplos fusos horários.
- Recuperação de senha.

## 10. Implementação

**Dependências externas:** Docker, Git, Node.js LTS e GitHub.
**Cronograma:** ordem das waves da seção 5.3, com pausa para revisão ao fim de cada uma. Esforço de referência do desafio: 8 a 12 horas.
**Recursos:** um agente implementador por feature, um agente avaliador de contexto vazio por avaliação e a revisão do autor.

## 11. Riscos

| Risco | Mitigação |
|---|---|
| Venda acima da lotação | Lock por evento e teste de rajada repetido com PostgreSQL real |
| Gateway sobrescreve cancelamento | Transição condicionada a `pending`, mesma ordem de lock |
| Features corretas isoladas e quebradas juntas | Critério cross-feature por aresta e Fluxo do avaliador automatizado na `main` |
| Conflito na wave paralela | Página de gestão com uma seção por arquivo e módulos separados |
| Diferença entre Windows e Linux | Tudo em container, `eol=lf` e validação final em clone limpo no WSL |
| Autoavaliação complacente | Avaliador sem o contexto da implementação, com evidência por item |
