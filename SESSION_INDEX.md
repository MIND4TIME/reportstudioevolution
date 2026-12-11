# SESSION_INDEX.md

Mapa denso de arranque — ler primeiro. Para as decisões e o porquê, ver [map.md](map.md) (esforço
de planeamento wayfinder, concluído) e [CLAUDE.md](CLAUDE.md).

## O que é isto

ReportStudio novo: gera os relatórios de assessment/evaluation que hoje o `m4t-op` produz, com o
input obtido sem intervenção manual. Planeamento fechado em `map.md`; isto é a fase de construção.

## Stack

Next.js 16 (App Router) + React 19 + TypeScript strict + Tailwind v4 + Neon (base própria) +
Supabase (só o contrato de leitura). Desvio às convenções M4T registado no ADR 0002. Convenções
completas em `M4T_STACK_CONVENTIONS.md`.

## Estado atual (3 nov 2026)

**Em resumo:** em produção em https://reportstudio-m4t.vercel.app, com o circuito completo
Tally → leitura diária 06:30 UTC → base Neon → Curadoria (só o que falta) → relatório PDF/PPTX,
sem Google Sheets. Todas as 21 Sheets do antigo cruzadas com a base (3 nov). O antigo corre em
paralelo, intocado. **Código só local** (branch `worktree-paridade-antigo`, sem remoto): o push
para um repo privado `MIND4TIME/reportstudio-evolution` foi pedido pelo Gonçalo mas está
bloqueado pelas permissões — ele corre `gh repo create` + `git push` à mão.

| Peça | Estado |
|---|---|
| Perguntas equivalentes PT/EN + idioma do relatório (11 dez 2026) | ✅ código local (commit, sem push) + `db/015` e seed (10 métricas, 34 textos) aplicados na base principal a 11 dez (antes testado num branch Neon, já apagado). ADR 0004. `report_metricas` + `report_question_equivalences`, lógica pura `lib/equivalencias.ts` aplicada em `/api/report/data` antes dos cálculos: textos da mesma métrica juntam-se em `≡chave` **só** quando o relatório tem ≥2 deles (senão nada muda); média de todas as respostas, n somado. Idioma: `edits.idioma` por relatório, `report_program_config.idioma` por programa, null = automático (textos fixos PT). Validado no browser: CTW CIO T8+T9 → Global com 4 barras (4.5/4.2/4.2/4.1, n=24), T8 14 respostas + tabela, EN/PT alternam e persistem, combinado OK. Relatórios que passam a juntar: CTW CIO set.26, ESTEVE P365 (com T1 out.25), CMP_GP P365 (T1 + T2–T5). UI: Definições → Equivalências PT/EN; idioma e subtítulo EN no Assessment por programa. |
| `submission_id` em falta no histórico (11 dez 2026) | ✅ 710 linhas `migrado-05` (190 envios) sem `submission_id` → não contavam em `countSubmissions`/`buildParticipantTable`. Preenchidas por `scripts/preencher-submission-id.mjs` (respondent_id + hora): 79 com o UUID antigo que a mesma submissão já tinha na base, 111 com o ID do Tally. Reverter: ids em `db/backfill/submission-ids-2026-12-11.json`. Rede de segurança no código (`idSubmissao` em `lib/report.ts`: sem ID, usa o da mesma submissão na base ou respondent_id + hora) — feita mas por gravar: está nos mesmos ficheiros que as equivalências. |
| Relatório combinado (11 dez 2026) | ✅ em produção (push para `main` a 11 dez). Validado no browser com CTW CIO+DC+XMAN: 51 páginas, individuais idênticos ao antes, edição no bloco DC aparece no individual, PDF e PPTX de 51 páginas. `/relatorio/combinado?sigla=CTW&p=CIO:T8 set. 26&p=DC&…` (`p=PROG` = todas as turmas). Capa geral + um bloco por programa (`components/report/ProgramaDeck.tsx`, o mesmo componente do `/relatorio`, sem capa/fim) + página final; PDF/PPTX únicos. Cada bloco grava no scope do seu programa (= individual); capa/fim no scope `__combinado__`. Seletor: "Ver relatório combinado" + "Ver N relatórios em separado". Cada programa é uma secção colapsável (fechadas por omissão; o export abre tudo). ADR 0003. |
| Cobertura Tally + Sheets → relatório (3 nov 2026) | ✅ As 15 Sheets pequenas cruzadas com a base por Submission ID / respondente+data / contagem por turma. **94 submissões do Tally anteriores ao corte** que só existiam nas Sheets recuperadas pela API do Tally (`app/api/migrate/em-falta`, só local, dry-run por omissão; salta o que já existe; o client da Sheet ganha quando é válido e diferente — 55 atribuições `origem='sheet'`). **17 linhas manuais** da Sheet XMAN assessment (T2/T5/T6, sem Tally) importadas como `sheet_backfill`. 12 atribuições vindas das Sheets (8 por respondente+dia, 2 CFA TR avaliação, 2 turmas `%3` estragadas). CMP_GP T4/T5 juntas a "T4 nov.25"/"T5 nov.25". Pós-corte: 189 no Tally, 0 em falta. Contagem por turma: 45/54 completas; as 9 restantes estão sem client também na Sheet ou na fila. **Não tocar:** as 61 linhas `legacy` sem cliente misturam pessoas diferentes sob a mesma chave (ex.: XMAN + COCKPIT) — nunca atribuir. |
| Barra do topo M4T (3 nov 2026) | ✅ `components/AppHeader.tsx` no `app/layout.tsx`: logótipo MIND4TIME à esquerda (→ início), separadores Relatórios · Curadoria · Definições, Sair. Escondida só em `/entrar`. |
| Formadores (3 nov 2026) | ✅ Definições → Formadores (`report_formadores`: sigla + nome completo, `db/009_formadores.sql`). Na app vê-se e grava-se a **sigla** (DS); no relatório para o cliente (banner "Trainers") sai o **nome completo** (`lib/formadores.ts`: `paraNomeCompleto`, `paraSigla` — nomes do RG/escritos à mão viram sigla). Corrigir formador no /curadoria é uma escolha da lista. Faltam os nomes de GM, LS, MT, PP (DS = Dulce Silva, GF = Gonçalo Fidalgo). |
| Seletor com design novo (3 nov 2026) | ✅ Só UI: passos numerados (Cliente → Programa → Período), iniciais e contagens, arquivar por ícone ao passar o rato, turmas em pílulas, barra fixa em baixo com o resumo e "Ver relatório", "Arquivados" como botão no topo. |
| `?client=` com espaços mal codificados (3 nov 2026) | ✅ `lib/parse-identifier.ts` trata `%20` e `%X` solto ("T4%3jun. 26" → "T4 jun. 26"). |
| Base própria no Neon (ADR 0002) | ✅ Migrada a 1 nov 2026 — projeto Neon `steep-feather-71057874` (`reportstudioevolution`, eu-central-1). Cópia validada por hash; relatórios dos 43 sigla+programa comparados com a versão Supabase (40 iguais, 3 CTW com nome completo em vez de só apelido). Ordem das linhas do relatório agora explícita. Projeto Supabase antigo `wljjwudodkcyibhrurqi` ainda existe — por apagar. |
| Edições versionadas + "Ver original" (ADR 0002) | ✅ Feito a 2 nov 2026. Tabela `report_edits` no Neon (`db/002_report_edits.sql`, append-only, chave `sigla|programa|turmas ordenadas`), rota `app/api/report/edits` (GET última + nº de versões, POST nova versão). `/relatorio` abre na última versão; "Guardar" grava; "Ver original" mostra só os dados, em só leitura, e volta sem perder o rascunho. Textos gravados só quando diferem do gerado (`data-edit-key`/`data-edit-default`, `lib/report-edits.ts`) — o que não foi editado acompanha os dados novos. Validado no browser (gravar → recarregar → original → voltar). Sem utilizadores: coluna `autor` fica a null. |
| Scaffold do repo (template M4T) | ✅ Feito. `npm run build`/`dev` validados. |
| Contrato de leitura (`04`) | ✅ Implementado. Schema `rse_contract` em `iisvudxjyuciuytlfiva`, 4 views, testado ponta a ponta via cliente separado. |
| Ingestão sem Sheets (`08`) | ✅ **Ligado** (`RSE_INGEST_ENABLED=true`, 21 set 2026). Filtro de deduplicação (`submitted_at > rse_meta.historico_cutoff`) validado — 820 linhas novas gravadas sem duplicar as 28 448 do `05`. Cron Vercel diário 06:30 UTC desde 3 nov (ver linha Resource Guru + cron) e botão "Ler o Tally agora" no /curadoria. |
| Migração do histórico (`05`) — parte 1 (o que já estava no Supabase) | ✅ Gravado: 28 448 linhas, 2 006 respondentes em `rse_responses` (`tally` 24 333 · `sheet_manual` 15 · `legacy` 4 100). Cutoff fixo em `rse_meta.historico_cutoff` = `2026-09-14T16:29:11Z`. |
| Migração do histórico (`05`) — parte 2 (Google Sheets) | ✅ Fechada a 3 nov 2026 (as 15 Sheets que faltavam: ver linha "Cobertura Tally + Sheets" no topo). Histórico da 1.ª passagem: **Descoberta:** o "buraco de ~5 483 linhas" são respostas VAZIAS na Pivoted (que a base nunca guardou) — nenhuma resposta com valor falta em submissões existentes. O que faltava eram submissões inteiras. Lidas 6 das 21 Sheets (as maiores: TR avaliação PT/EN, P365 assessment PT/EN, CIO assessment EN, COLAB assessment PT) via Drive MCP (xlsx, fora do repo). Importadas **2 115 linhas / 258 submissões** com `origem='sheet_backfill'` e forms `sheet:<id>` (GOLDENERGY P365 T1–T6 abr.25, LEROY P365 T10/T11, SBOCK COLAB365 T1/T2, CTW CIO/XMAN antigos) e **22 atribuições** de respostas `legacy` que já existiam sem cliente (SYSMEX P365 T1 fev.25, LACTOGAL P365 T3 mai.25) por igualdade de conteúdo — `rse_atribuicoes.origem='sheet'`. Linhas antigas de turmas que já tinham dados ficaram de fora para não duplicar (ENGEX P365 T1 jul.25 24, LEROY COLAB365 T13 9, LEROY P365 T12 7). Script `scripts/aplicar-sheets.mjs` (idempotente, reversível pelos marcadores). **Falta:** as outras 15 Sheets (as pequenas vinham inline no MCP — precisam de outro método). |
| Formador/datas, correção pontual (`03`) | ✅ Ecrã construído em `/curadoria` (22 set 2026) — duas secções: identificador por resolver (corrige `rse_responses` diretamente) e formador/datas (override em `rse_turma_overrides`, nunca escreve no contrato). Banner do `/relatorio` já mostra formador/período por turma. **Falta:** ninguém ainda percorreu a fila — 4 381 linhas de identificador e as turmas sem `formador` no contrato continuam por resolver, só que agora há onde o fazer. |
| UI do relatório (`02`/`07`) | ✅ Construída e validada no browser com dados reais (ESTEVE — P365, o scope de referência do `07`). Seletor (`/`) + relatório (`/relatorio`): banner, Training Assessment/Evaluation (global + por turma), perguntas abertas, tabela de avaliações individuais com "Média da turma". |
| Paridade com o ReportStudio antigo (2 nov 2026) | ✅ `/relatorio` é agora um deck de páginas 960×540 com a ordem do `report.html` do m4t-op: tabelas individuais (colunas por pergunta) → capa → banner (formador/scope do `turma_info`) → capas de secção → Global (>1 turma) + 1 gráfico por turma → perguntas abertas paginadas → end page. Edição em ecrã: texto, apagar/repor páginas, Resumo, cor por barra, rótulos (por secção), selecionar perguntas, orientação (evaluation), largura. Export: PDF (imagem por página) e PPTX nativo/editável (porte dos renderers antigos; ~1,9 MB para 24 slides). Validado no browser com ESTEVE — P365. Curadoria aplicada (ver linha abaixo). |
| **Produção na Vercel** (3 nov 2026) | ✅ https://reportstudio-m4t.vercel.app — projeto Vercel `reportstudio-m4t` (`prj_YPt1LFMQpI40kTmngS7mBTZ4xjFb`, conta "fidalgom4t's projects"), separado das apps intocáveis. **Desde 30 nov 2026 está ligado ao GitHub** (`MIND4TIME/reportstudioevolution`, privado; branch de produção `main`): push para `main` → deploy de produção. Antes era deploy direto do computador (`npx vercel deploy --prod --yes`, a partir do worktree `paridade-antigo`, que tem o `.vercel/`); `.vercelignore` deixa de fora docs/levantamento/issues/scripts/seed/.env. Env vars de produção enviadas por `bash scripts/vercel-env.sh` (lê `.env.local`; `VERCEL_APP_PASSWORD` → `APP_PASSWORD`). Acesso: ecrã `/entrar` com password única (`proxy.ts` + `lib/sessao.ts`, cookie HMAC 30 dias; falha fechada sem `APP_PASSWORD`); em local sem password. `/api/migrate/historico` e `/api/migrate/em-falta` desligadas em produção. Cron Tally 06:30 UTC. Testado: sem sessão → /entrar e API 401; com sessão 135 turmas/34 clientes, ESTEVE 49 respostas. |
| Secção das respostas do Tally (3 nov 2026) | ✅ CORRIGIDO: as 180 respostas lidas do Tally desde 14 set estavam com `section = null` (a ingestão só a punha com `rse_forms.tipo` curado, e nenhum estava) → não apareciam no relatório. Agora `lib/forms.ts` deduz do nome ("avaliação"/"evaluation" → evaluation; resto → assessment) e a língua ([PT]/[EN]); classificação à mão em `rse_forms.tipo` ganha. Reingestão: 100 evaluation + 80 assessment. A verificação conta `semSeccao`. Separador Avaliação das Definições agrupado por formulário: padrão (TR avaliação [PT]/TR evaluation [EN], `eFormPadraoAvaliacao`), exceções, histórico importado. |
| Definições, exceções e verificação (3 nov 2026) | ✅ em produção. `/definicoes` (= `/curadoria/relatorio`) tem DOIS separadores: **Avaliação — geral** (igual para todos os programas: regras com `programa = null` em `report_text_questions`/`report_hidden_questions`, "só as escolhidas" em `rse_meta.avaliacao`, por defeito ligado — `lib/avaliacao-config.ts`) e **Assessment — por programa** (`locked` do programa só vale para o assessment). Antes: por programa, perguntas abertas que aparecem, perguntas numéricas no gráfico (`report_hidden_questions`), rótulos/ordem, título. Exceções num relatório: perguntas abertas fora das Definições mostradas só ali (`edits.extras`); numéricas escondidas voltam em "Selecionar perguntas". Verificação Tally ↔ RS (`/api/verificacao/tally`, botão no /curadoria): por form, Tally desde o corte vs base, vazias, em falta, incompletas, tipos não lidos, exemplo seguido de ponta a ponta. Resultado a 3 nov: 184 no Tally, 180 na base, 4 vazias, 0 em falta, 0 incompletas, 0 tipos não lidos. Ingestão lê MATRIX (1 pergunta por linha) e escolhas; email/telefone/ficheiros ignorados de propósito; retry em 429. Fila sugere identificador (mais comum no mesmo form real, ±30 dias). |
| Editor da curadoria (3 nov 2026) | ✅ `/curadoria/relatorio` (rota `app/api/curadoria/relatorio`): por programa — título/subtítulo do banner, "só as perguntas abertas escolhidas" (locked), omitir gráficos de assessment, lista das perguntas abertas vistas nos dados com checkbox (as "gerais" de evaluation não se desmarcam por programa), rótulo curto + ordem das numéricas (grava ao sair do campo). Testado: marcar "08." no P365 fá-la aparecer no relatório ESTEVE; desmarcar repõe. |
| Resource Guru + cron Tally (3 nov 2026) | ✅ em produção (deploy 3 nov; env vars enviadas). Falta só o Gonçalo carregar "Ligar ao Resource Guru" no /curadoria de produção (uma vez). Detalhe: app OAuth própria (`rg_tokens`, `lib/resource-guru.ts` + `lib/rg-sugestao.ts`, rotas `app/api/auth/resourceguru/*`, `app/api/report/formador-sugestao`), sugestão no topo do relatório com "usar". Cron Vercel 06:30 UTC (`vercel.json`) → `/api/ingest/tally` com `CRON_SECRET` (o proxy deixa passar só essa); botão "Ler o Tally agora" no `/curadoria`. Leitura testada em local: 23 s, 40 forms, 185 submissões pós-corte. Falta: correr `scripts/vercel-env.sh` (envia CRON_SECRET e RESOURCE_GURU_*), deploy, e o Gonçalo ligar o RG em produção. |
| Respostas sem identificador (`?client=` vazio) (3 nov 2026) | ✅ Fila no `/curadoria` **por resposta** (data, formulário, participante, client bruto; seleção múltipla; atribuir com identificador completo "SIGLA PROG TURMA"). Antes juntava todas as vazias num grupo e atribuía-as ao mesmo cliente. Registo durável em `rse_atribuicoes` (`db/004_atribuicoes.sql`); `upsertResponses` já não apaga sigla/programa/turma com nulls do Tally e reaplica as atribuições no fim de cada ingestão (testado: atribuição sobrevive a reingestão com client vazio). A 3 nov, depois da recuperação: por resolver = 61 `legacy` (não atribuir — misturam pessoas), 19 APGEI GESTÃO (`aegonsantanderT1/T2`), 2 COCKPIT ("MCT CUSTOM", sem turma), SBOCK &&AALM, 1 UX sem client também na Sheet, e as que chegam novas sem client. |
| Seletor (`/`) e arquivo (2 nov 2026; design novo a 3 nov) | ✅ Três colunas como o `index.html` antigo — Cliente (alfabético, pesquisa) → Programa → Período (cronológico, "Selecionar todos") — e bloco de turmas por baixo. 🗄 arquivar por cliente / programa / período (`report_archived_scopes`, rota `app/api/report/archive`), lista "Arquivados" com desarquivar; a rota `scope` filtra o arquivado. Sem nome da empresa: `rse_contract.crm_empresas` tem `sigla` vazia. |
| Formador escrito no relatório (2 nov 2026) | ✅ Editar "Trainers" no banner + Guardar → grava o formador em `rse_turma_overrides` (rota `app/api/report/formador`, só mexe no formador, não nas datas): turmas sem formador; com 1 turma, corrige-a; várias turmas já com formador → não propaga, avisa para o /curadoria. |
| Curadoria `report_*` na base própria (ticket 04, dec. 2) | ✅ Dados copiados a 2 nov 2026 por **leitura única autorizada pelo Gonçalo** de `public.report_*` da produção (exceção pontual à regra "nunca ler public.*"; nada escrito lá). 7 programas, 92 rótulos, 29 perguntas abertas; `scope_overrides`/`archived_scopes` vazias. Seed em `db/seed/curadoria-2026-11-02.json`, import `node scripts/seed-curadoria.mjs` (só se vazias), cópia validada por md5 por linha = produção. O relatório usa: título/subtítulo do banner, rótulos curtos + `sort_order` nos gráficos e colunas da tabela individual, `locked` → só perguntas abertas curadas (as escondidas aparecem contadas no topo), `skip_assessment_charts`. Comparação de perguntas normalizada (`lib/report-curadoria.ts` — aspas, acentos, `&gt;`, " *"). **Falta:** ecrã para editar a curadoria (hoje só por SQL); lacunas herdadas — no P365 evaluation as perguntas 01–07 do form EN novo não têm rótulo e "08./09." e "Any additional comments" não estão curadas (escondidas, como no antigo). Overrides por scope e arquivo ainda não aplicados (tabelas vazias). |

## Duas bases de dados — não confundir

| | Onde | Papel | Cliente |
|---|---|---|---|
| **Base própria** | Neon `steep-feather-71057874` (`DATABASE_URL`) — a mesma em local e em produção | Tabelas deste repo — `rse_responses`, `rse_forms`, `rse_meta`, `rse_turma_overrides`, `rse_atribuicoes`, `rg_tokens`, `report_edits`, `report_*` (curadoria, arquivo, formadores). Schema em `db/*.sql` (`node scripts/apply-schema.mjs`). | `db()` em `lib/db.ts` (SQL tagged template, só server-side) |
| **Contrato de leitura** | Supabase `iisvudxjyuciuytlfiva` (dashboard "M4T-DEV" — é a produção real do m4t-op) | Só leitura, só schema `rse_contract`. `RSE_CONTRACT_SUPABASE_*` | `contractDB()` em `lib/supabase.ts` |

**Nunca as trocar.** Escrever na base própria é seguro; escrever (ou sequer ler `public.*`) na do
contrato viola a restrição dura do mapa. `supabase/rse_app/*.sql` é histórico (base antiga).

## Contrato de leitura — como usar

```ts
import { contractDB } from "@/lib/supabase";
const { data } = await contractDB().from("survey_responses").select("...").limit(n);
```

`contractDB()` já aponta para o schema `rse_contract` do projeto de produção — não chamar
`.schema(...)` outra vez. Views disponíveis (SQL em `supabase/rse_contract/001_create_contract_schema.sql`):
- `rse_contract.survey_responses` — respondent_id, submission_id, submitted_at, sigla, programa, turma, client_raw, section, lang, question, answer_value, answer_text
- `rse_contract.turma_info` — sigla, programa, turma, formador, sessao_inicio, sessao_fim, ano
- `rse_contract.consultants` — code, name, color, active
- `rse_contract.crm_empresas` — sigla, nome

Rota de referência: `app/api/respostas/route.ts` (filtros sigla/programa/turma, `limit` obrigatório).

**Manutenção:** se a `m4t-op` mudar o esquema de `public.*` por baixo destas views, ninguém aqui é
avisado automaticamente (disciplina, não enforcement — decisão do `04`). Se uma rota começar a
falhar, confirmar primeiro se a view ainda bate com `public` antes de assumir bug no código novo.

## Produção real — nunca confiar no rótulo

`iisvudxjyuciuytlfiva` (dashboard rotulado "M4T-DEV") é a produção real do m4t-op — é lá que o
contrato de leitura vive. `myvnjnvnthzxshxidnwu` (dashboard "FLOWISE") **não tem nada a ver com
este esforço** — está pausado por defeito e tem dados de um CRM/agente de vendas próprio (tabelas
`crm_pessoas`, `daily_calls`, `weekly_cold_calls_lists`, etc.). Foi acordado brevemente a 15 set
2026 para inspeção e voltou a ser pausado sem alterações. Ver `CONTEXT.md` § Produção real.

## Restrição dura (herdada do mapa)

Nada aqui escreve em `public.*` nem afeta o pipeline Tally→Sheets→Apps Script/`sync-sheets` da
produção atual. Este repo só lê.

## Armadilha conhecida: limite de 1000 linhas (só no contrato)

O PostgREST do Supabase só devolve 1000 linhas por `.select()` sem `.range()` — sem erro, só dados a
menos. Já não afeta a base própria (Neon, SQL direto, sem limite), mas continua a valer para
`contractDB()`: qualquer leitura grande do contrato tem de paginar em loop com `.range()` (ver
`app/api/migrate/historico/route.ts`).

## Ordem das linhas

Nunca depender da ordem física da tabela: o relatório numera "Participante N" e ordena perguntas
pela ordem de chegada das linhas — por isso `report/data` tem `order by` explícito.
