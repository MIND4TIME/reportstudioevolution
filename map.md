# Mapa — ReportStudio com input 100% automático

Tracker: markdown local (`ReportStudioEvolution/`). Tickets em `issues/`, ficheiros de apoio em `assets/`.
Sucede ao [mapa de levantamento](levantamento/map.md), que mapeou o sistema atual.

## Destination

Um **ReportStudio novo, em repositório próprio**, que produz o **mesmo conteúdo de relatório** que
hoje e cujo **input é obtido sem nenhuma intervenção manual** — nem para as respostas, nem para os
metadados de scope (formador, datas).

Chegámos ao fim quando estiver decidido, ao ponto de alguém poder ir construir: como se garante o
identifier na origem, de onde o repo novo lê sem tocar na produção, como o repo novo ingere sem
depender de Google Sheets, como entram o formador e as datas, como migra o histórico, e como se
prova que o output é equivalente. **Decidido, não construído.**

**Mapa concluído — 15 set 2026.** As seis decisões acima estão todas fechadas (`01`, `04`, `08`,
`03`, `05`, `07`). Stack/deploy e observabilidade ficam deliberadamente por fora, como notas para
quem for construir decidir no terreno (ver *Not yet specified*), não como tickets deste esforço —
decisão do Gonçalo ao fechar a frontier vazia.

## Notes

- Domínio: `m4t-op` (`github.com/MIND4TIME/opdashboard`) é o sistema atual; o novo vive em repo
  próprio, no molde do `kanban-op`.
- Skills por sessão: `grilling` e `domain-modeling` (default), `research` para tickets AFK.
- PT-PT nas notas; termos técnicos e código em inglês.
- Nada de inventar estado vivo: o que não se verifica vai para um ticket, não para uma afirmação.
- **Supabase de produção real: `iisvudxjyuciuytlfiva`.** `myvnjnvnthzxshxidnwu` (rotulado "FLOWISE"
  no dashboard) está INACTIVE, não é o m4t-op. O rótulo "M4T-DEV" no dashboard do `iisvudxjyuciuytlfiva`
  é enganador — é o que serve o `qualisdashboard.vercel.app` ao vivo. Confirmado por cruzamento de
  dados em `02`, 15 set 2026. Dois projetos Vercel apontam ao mesmo repo: `opdashboard`
  (`qualisdashboard.vercel.app`, vivo) e `m4t-op` (`m4t-op.vercel.app`, sem env vars — não é o site
  em produção apesar do nome).

### Restrição dura

**Nada neste esforço pode afetar a produção do ReportStudio atual.** O pipeline vivo
(Tally → Sheets → Apps Script 06:20 UTC → GitHub Pages, e a `m4t-op` com o `sync-sheets` às 06:30)
continua a correr intocado. O sistema novo nasce **ao lado**. O cutover é uma decisão futura,
fora deste mapa.

### Decisões de partida (ronda de grilling, 15 set 2026)

| | Decisão |
|---|---|
| **Q1** | **Corrigir na origem.** O identifier passa a chegar sempre completo e correto; a correção manual na Sheet deixa de ser precisa porque deixa de haver o que corrigir. (As correções anteriores foram feitas para garantir que os dados existiam — não para serem permanentes.) |
| **Q2** | **Mesmo conteúdo, liberdade no rendering** — *por enquanto*. Mesmas secções, mesmos cálculos; como é desenhado é livre. |
| **Q3** | **O histórico migra todo.** As ~32k linhas, incluindo a atribuição manual que só existe na Sheet, entram no sistema novo. |
| **Q4** | **Repositório próprio**, como o `kanban-op`. (Não dentro da `m4t-op`.) |
| **Q5** | **Input = respostas + metadados derivados.** Formador vem de `turma_info`, datas vêm das sessões do Resource Guru; o seletor passa a confirmar, não a preencher. A curadoria editorial (que perguntas abertas mostrar) **continua a ser decisão humana**. |

### Factos já estabelecidos (não voltar a levantar)

- Mapa de I/O do sistema atual: [levantamento/assets/io-map.md](levantamento/assets/io-map.md)
- Inventário vivo do Tally: [levantamento/assets/tally-inventory.md](levantamento/assets/tally-inventory.md)
- Inventário do output e campos obrigatórios: [assets/output-inventory.md](assets/output-inventory.md)

## Decisions so far

- **`01` Garantir o identifier na origem** (grilling, 15 set 2026): sem bloqueio de acesso na
  origem (best-effort — Tally não permite hidden field obrigatório); links/QR antigos continuam a
  funcionar sem alteração; no ponto de leitura do repo novo, um identifier sem turma conhecida
  nunca é descartado, só marcado alto (lista "por resolver" + aviso ativo); os 6 sítios que fazem
  `split(/\s+/)` à mão consolidam numa função única com normalização Unicode agressiva. Detalhe:
  [issues/01-identifier-na-origem.md](issues/01-identifier-na-origem.md).
- **`02` Cobertura real do input hoje** (leitura Supabase, 15 set 2026): **82,2%** (23 394/28 448)
  das linhas de `survey_responses` já chegam completas ao relatório sem mão humana; o resto falha
  sobretudo em `client_raw` vazio/mal partido. Achado maior: a produção real é
  `iisvudxjyuciuytlfiva`, não `myvnjnvnthzxshxidnwu` — o mapa e a memória tinham isto trocado (ver
  Notes). Detalhe: [issues/02-cobertura-real-do-input.md](issues/02-cobertura-real-do-input.md).
- **`03` Formador e datas sem mão** (leitura + grilling, 15 set 2026): cobertura bem mais baixa que
  o conteúdo — `formador` só em 68,8% das turmas com respostas, datas de sessão só em 39,2%. Sem
  formador/datas confirmados, a turma **nunca desaparece**, só fica "por confirmar" (mesma lógica de
  pendentes do `01`). Co-formadores ficam fora de scope (zero casos hoje, campo de texto livre
  continua). O seletor mostra o que o sistema derivou e **deixa corrigir**, registado como override
  humano, sem contaminar a próxima sync. Detalhe:
  [issues/03-formador-e-datas-sem-mao.md](issues/03-formador-e-datas-sem-mao.md).
- **`04` Como o repo novo lê sem tocar na produção** (grilling + domain-modeling, 15 set 2026): lê
  a produção real (`iisvudxjyuciuytlfiva`, não `myvnjnvnthzxshxidnwu`) read-only, através de uma
  camada fina de views/RPC — o "contrato de leitura" — nunca tabelas cruas; as tabelas `report_*`
  de curadoria mudam de casa para a base própria do repo novo; deriva de esquema gere-se por
  disciplina (quem migra a `m4t-op` atualiza a view no mesmo commit — enforcement automático fica
  para a Observabilidade); o repo novo nunca lê, por pedido, mais do que o equivalente de hoje.
  Modelo de domínio fixado em [CONTEXT.md](CONTEXT.md) e
  [ADR 0001](docs/adr/0001-leitura-via-contrato-de-views.md). Detalhe:
  [issues/04-ler-sem-tocar-na-producao.md](issues/04-ler-sem-tocar-na-producao.md).
- **`07` Como se prova que o output é o mesmo** (grilling, 15 set 2026): equivalência de
  **conteúdo e estrutura, não pixel a pixel** (paridade visual contradiria a liberdade de
  rendering da Q2). Scope de referência: **ESTEVE — P365 — mai.26** (cumpre múltiplas turmas,
  resposta vazia, paginação de texto longo, sort_order preenchido, atribuição manual só na
  Sheet). Os bugs atuais (`sort_order` ineficaz, respostas vazias descartadas) fazem parte do
  "mesmo output" a replicar — corrigi-los é matéria de pós-cutover. Comparação só ao nível do
  HTML pré-export, não PDF/PPTX. Aprovação: Gonçalo, por comparação lado a lado, sem processo
  formal. Detalhe: [issues/07-provar-que-o-output-e-o-mesmo.md](issues/07-provar-que-o-output-e-o-mesmo.md).
- **`08` Ingestão sem Sheets** (grilling, 15 set 2026): pull agendado (cron diário) à API REST do
  Tally, não webhook — a documentação do Tally não tem webhook por workspace nem API para o criar
  por programa, só clique manual por form, o que manteria "form novo = trabalho novo" apenas
  deslocado. Um pull lista os forms sozinho, resolvendo auto-descoberta e robustez ao mesmo tempo.
  Traz todos os forms sem filtro de workspace (confia no alerta, não numa lista de exclusões
  esquecida). Alerta ativo obrigatório quando o pull falha (mecanismo fica para a Observabilidade).
  Correção pontual (clientes que o Tally não conhece) ganha um ecrã de curadoria no repo novo, a
  mesma fila "por resolver" do `01`/`03` — um só mecanismo de pendências. Fica pronto mas
  desligado: corre em teste, só grava a sério depois de o `05` fechar a regra de deduplicação
  contra o `04`. Detalhe: [issues/08-ingestao-sem-sheets.md](issues/08-ingestao-sem-sheets.md).
- **`06` O que resta a correr do legado** (AFK + decisão, 15 set 2026): trigger diário do Apps
  Script confirmado ativo (06:20 UTC verão / 07:20 UTC inverno); GitHub Pages com 0 visitas reais
  em 14 dias. **Fechado sem aprofundar** a checklist restante (triggers extra, buraco de 5 semanas
  jul–set, acessos às sheets, os 176 clones do repo) — o destino já manda tudo isto desaparecer no
  cutover, e a restrição dura protege por política enquanto isso não acontece, não por este ticket
  ter confirmado os detalhes. Risco aceite, não investigado; reabrir se o `05`/`08` precisarem de
  tocar perto das Sheets antes do cutover. Detalhe:
  [issues/06-legado-o-que-nao-se-toca.md](issues/06-legado-o-que-nao-se-toca.md).
- **`05` Migração do histórico** (leitura + grilling, 15 set 2026): achado — o `data.json` legado
  tem 32 265 linhas mas o Supabase, no mesmo período, só 26 782 (~5 483 em falta, bug de dedup do
  io-map §11); `legacy-N` são 4 100 linhas/83 respondentes, não as ~104 de memória. **Fonte:
  Supabase + backfill único direto da Sheet** para o que falta (o `data.json` não volta a ser
  usado depois desta migração). Uma vez, não continuado — congela num ponto de corte. Verificação
  por processo (Gonçalo deposita, cruza-se por respondente distinto, não por linha). `legacy-N`
  entra como está, "por confirmar". Atribuição humana registada pelo ecrã de curadoria do `08`, sem
  desenho à parte. **Deduplicação com o `08`: `submitted_at` acima da data de corte** — resolve o
  ponto 5 do `08` em aberto. Detalhe:
  [issues/05-migracao-do-historico.md](issues/05-migracao-do-historico.md).

### Frontier (abertos e desbloqueados)

Nenhum ticket aberto. Todas as decisões deste mapa estão fechadas — ver *Not yet specified* para o
que ainda falta afiar antes de poder abrir mais tickets.

**Estado da construção (3 nov 2026)** — detalhe em [SESSION_INDEX.md](SESSION_INDEX.md):
o sistema novo existe e está em produção (https://reportstudio-m4t.vercel.app, Vercel, deploy do
computador). Circuito: Tally → pull diário 06:30 UTC (`08`) → base Neon própria → fila única "por
resolver" na Curadoria (`01`/`03`/`08`) → relatório com edição versionada e PDF/PPTX (`07`).
Histórico (`05`) fechado: Supabase + as 21 Sheets cruzadas, 94 submissões só-Sheet recuperadas pela
API do Tally. O antigo continua intocado em paralelo (restrição dura).

## Not yet specified

- **O cutover.** Quando e como a Sheet **da produção atual** morre, o Apps Script desliga e o
  GitHub Pages sai de cena. Deliberadamente adiado pela restrição dura. **Já desbloqueado em
  parte (3 nov 2026):** o sistema novo existe e tem os mesmos dados; falta o Gonçalo aprovar a
  equivalência do `07` lado a lado e decidir a data. A arquitetura de ingestão do sistema novo em
  si — sem Sheets, desde o primeiro dia — já não é fog, é o `08`.
- **Os bugs do relatório atual** (o `sort_order` que nunca bate, as respostas vazias descartadas
  em silêncio, o estado que vive em `localStorage`): corrigem-se no novo, no antigo, ou nos dois?
  Depende do cutover.
- ~~**Stack e deploy do repo novo.**~~ Resolvido na construção: Next.js 16 + Neon (ADR 0002),
  Vercel `reportstudio-m4t` com password à entrada, deploy pela CLI. Código ainda sem remoto
  (push para repo privado `MIND4TIME/reportstudio-evolution` pendente de ação do Gonçalo).
- **Observabilidade.** O webhook já esteve 5 dias sem entregar sem ninguém dar por isso; um
  pipeline "100% automático" sem alarme é um pipeline que falha em silêncio. Inclui agora também
  alertar sobre quebras do contrato de leitura do `04` (a view mudar de forma sem aviso). **Meio
  caminho (3 nov):** há o botão "Confirmar que nenhuma resposta do Tally se perdeu" na Curadoria
  (verificação a pedido), mas nenhum alerta ativo quando o cron falha. Falta afiar a pergunta.

## Out of scope

- **Mudar o que o relatório mostra** — secções, cálculos e conteúdo ficam iguais (Q2).
- **Alterar o pipeline em produção** — qualquer mudança à `m4t-op`, às Sheets ou ao Apps Script
  enquanto durar este esforço (restrição dura).
- **Automatizar a curadoria editorial** — que perguntas abertas mostrar a um cliente é uma escolha
  humana, não um dado (Q5, opção (c) rejeitada).
