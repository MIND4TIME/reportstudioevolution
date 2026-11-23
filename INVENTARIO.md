# INVENTARIO.md — onde está o quê (consulta rápida)

Ficheiro de lookup: **ler só a secção que interessa** (credenciais, componentes, rotas…). Estado e
porquê ficam no `SESSION_INDEX.md`. Valores secretos **nunca** aqui — só o nome e onde vivem.
Atualizado a 10 nov 2026 (branch `worktree-paridade-antigo`, último commit `077fc98`).

## 1. Credenciais / variáveis de ambiente

Vivem em `.env.local` (raiz do worktree; cópia igual em `ReportStudioEvolution/.env.local`) e, em
produção, na Vercel (enviadas por `bash scripts/vercel-env.sh`, que não mostra valores). Para ver
só os nomes: `sed -E 's/=.*/=…/' .env.local`.

| Variável | Para quê | Lida em | Vercel? | Onde se obtém/renova |
|---|---|---|---|---|
| `DATABASE_URL` | Base própria Neon | `lib/db.ts`, `scripts/*.mjs` | ✅ | Neon MCP `get_connection_string` (projeto `steep-feather-71057874`) |
| `RSE_CONTRACT_SUPABASE_URL` / `_ANON_KEY` | Contrato de leitura (só `rse_contract`) | `lib/supabase.ts` | ✅ | Supabase MCP `get_project_url` / `get_publishable_keys` em `iisvudxjyuciuytlfiva` |
| `NEXT_PUBLIC_SUPABASE_URL` / `_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Base antiga Supabase `wljjwudodkcyibhrurqi` (só `scripts/copy-supabase-to-neon.mjs`) | — app não usa | ❌ | Histórico; morre quando se apagar esse projeto |
| `TALLY_API_KEY` | API REST do Tally (ingestão, verificação) | `lib/tally.ts` | ✅ | Tally → Settings → API keys |
| `RSE_INGEST_ENABLED` | Liga a ingestão (`true`) | `app/api/ingest/tally` | ✅ | — |
| `CRON_SECRET` (fallback `RSE_CRON_SECRET`) | Cron Vercel → `/api/ingest/tally`; o `proxy.ts` deixa passar | `proxy.ts`, `app/api/ingest/tally` | ✅ | Qualquer string aleatória |
| `VERCEL_APP_PASSWORD` → **`APP_PASSWORD`** na Vercel | Password do ecrã `/entrar` (fallback enquanto não houver linha em `report_passwords`) | `lib/passwords.ts`, `proxy.ts` | ✅ (renomeada) | Mudar na app: Definições → Passwords |
| `DEFINICOES_PASSWORD` | 2.ª porta (`/entrar-definicoes`) | idem | ✅ | idem |
| `RESOURCE_GURU_CLIENT_ID` / `_SECRET` / `_REDIRECT_URI` | App OAuth própria do RG | `lib/resource-guru.ts` | ✅ | developers.resourceguruapp.com; redirect prod = `https://reportstudio-m4t.vercel.app/api/auth/resourceguru/callback` |
| `RESOURCE_GURU_ACCOUNT` | Subdomínio RG (omissão `mind4time`) | `lib/resource-guru.ts` | ❌ (não precisa) | — |
| `VERCEL_OIDC_TOKEN` | Gerado pela CLI (`vercel env pull`) | — | — | Automático |

Segredos guardados **na base** (Neon), não em env: `report_passwords` (hash PBKDF2 das 2 portas),
`rg_tokens` (tokens OAuth do Resource Guru — ligar em `/curadoria` → "Ligar ao Resource Guru").

## 2. Serviços externos e IDs

| Serviço | ID / URL | Nota |
|---|---|---|
| Produção | https://reportstudio-m4t.vercel.app | Deploy: `npx vercel deploy --prod --yes` na raiz (sem GitHub) |
| Vercel | projeto `reportstudio-m4t` `prj_YPt1LFMQpI40kTmngS7mBTZ4xjFb`, team `team_YSqDzglotZP2aiYgtdVoTo13` | `.vercel/project.json`; `.vercelignore` exclui docs/scripts/seed/.env |
| Cron | `vercel.json`: `/api/ingest/tally` às 06:30 UTC | |
| Neon (base própria) | `steep-feather-71057874` (`reportstudioevolution`, eu-central-1) | Mesma base em local e produção |
| Supabase contrato | `iisvudxjyuciuytlfiva` (rotulado "M4T-DEV" = **produção real** do m4t-op) | Só leitura, só `rse_contract.*` |
| Supabase antigo | `wljjwudodkcyibhrurqi` | Por apagar |
| Supabase "FLOWISE" | `myvnjnvnthzxshxidnwu` | Nada a ver com isto |
| Resource Guru | conta `mind4time`, API `api.resourceguruapp.com/v1/mind4time` | |
| Git | sem remoto; push pedido para `MIND4TIME/reportstudio-evolution` (feito à mão por ele) | Regra: push nunca pelo Claude |

## 3. Base própria — tabelas por migração (`db/*.sql`, aplicar: `node scripts/apply-schema.mjs`)

| Ficheiro | Tabelas |
|---|---|
| 001_schema | `rse_forms`, `rse_responses`, `rse_meta` (inclui `historico_cutoff`, `avaliacao`), `rse_turma_overrides` |
| 002_report_edits | `report_edits` (append-only, versões) |
| 003_curadoria | `report_program_config`, `report_question_labels`, `report_text_questions`, `report_scope_overrides`, `report_archived_scopes` |
| 004_atribuicoes | `rse_atribuicoes` |
| 005_resource_guru | `rg_tokens` |
| 006_perguntas_ocultas | `report_hidden_questions` |
| 007_arquivo_turma / 008_avaliacao_geral | (alterações a tabelas existentes) |
| 009_formadores | `report_formadores` (sigla + nome) |
| 010_regras_client | `rse_regras_client` |
| 011_passwords | `report_passwords` |
| 012_espelho_tally | `rse_responses_removidas` (linhas retiradas pelo espelho 1:1 com o Tally, em jsonb; marca as do pull como `origem = 'tally_api'`) |

Seed: `db/seed/curadoria-2026-11-02.json` → `node scripts/seed-curadoria.mjs` (só se vazias).

## 4. Componentes e libs (o que reutilizar)

| Preciso de… | Onde |
|---|---|
| SQL na base própria | `db()` em `lib/db.ts` (+ `upsertResponses`, `aplicarAtribuicoes`, `lerFormadores`) |
| Ler o contrato | `contractDB()` em `lib/supabase.ts` (paginar com `.range()` — limite 1000) |
| Tally | `lib/tally.ts`: `listAllForms`, `fetchFormSubmissions`, `extractSubmissions`; tipo do form `lib/forms.ts` |
| Identificador `?client=` | `lib/parse-identifier.ts`: `parseIdentifier`, `proporIdentificador`, `isUnresolved` |
| Cálculos do relatório | `lib/report.ts`: `computeAverages`, `buildParticipantTable`, `collectTextAnswers`… |
| Páginas do deck 16:9 | `components/report/DeckPages.tsx` (Hero, Banner, CapaSecao, Chart, ParticipantTable, Text, Summary, End); barras `DeckChart.tsx`; helpers `lib/report-deck.ts` |
| Export PDF/PPTX | `lib/export.ts`: `exportDeckPdf`, `exportDeckPptx` |
| Edições versionadas | `lib/report-edits.ts` + rota `api/report/edits` |
| Curadoria (rótulos, ordem, perguntas abertas) | `lib/report-curadoria.ts`; config avaliação geral `lib/avaliacao-config.ts` |
| Formadores sigla ↔ nome | `lib/formadores.ts`: `paraSigla`, `paraNomeCompleto` |
| Resource Guru | `lib/resource-guru.ts` (OAuth + `rgBookings`…), sugestão `lib/rg-sugestao.ts` |
| Sessão / passwords | `lib/sessao.ts` (cookie HMAC 30 d), `lib/passwords.ts`, `lib/entrar.ts`, `proxy.ts` |
| Arquivo | `lib/arquivo.ts` |
| UI base | `components/Modal.tsx`, `AppHeader.tsx` (barra M4T), `DefinicoesTabs.tsx`, `QuestionBarChart.tsx` |
| Cores / datas | `lib/brand.ts` (`BRAND`, `REPORT`, `chartColor`), `lib/dates.ts` (Lisboa) |

## 5. Páginas e rotas API

Páginas: `/` seletor · `/relatorio` · `/curadoria` · `/definicoes` (= `/curadoria/relatorio`) ·
`/entrar` · `/entrar-definicoes`.

API (`app/api/…`): `report/{data,scope,edits,archive,formador,formador-sugestao}` ·
`curadoria/{identificador,relatorio,formadores,regras}` · `ingest/tally` (cron) ·
`verificacao/tally` · `auth/resourceguru/{,callback,estado}` · `definicoes/passwords` ·
`entrar`, `entrar-definicoes` · `formadores` · `respostas` · `migrate/{historico,em-falta}`
(só local, desligadas em produção).

## 6. Scripts (`scripts/`, todos leem `.env.local`)

`apply-schema.mjs` (migrações) · `seed-curadoria.mjs` · `aplicar-sheets.mjs` (import Sheets,
idempotente) · `copy-supabase-to-neon.mjs` (histórico) · `vercel-env.sh` (envia env → Vercel).

## 7. Registo de alterações (resumo do `git log`)

| Data | O quê |
|---|---|
| 1 out | Primeiro commit (reorganização) |
| 1 nov | Base própria Supabase → Neon (ADR 0002) |
| 2 nov | Deck 16:9 com paridade; edições versionadas; curadoria `report_*` no Neon; seletor em colunas + arquivo; export grava antes |
| 3 nov | Vercel + ecrã `/entrar`; fila de respostas sem identificador; Resource Guru + cron Tally; import Sheets; editor da curadoria; Definições/exceções/verificação Tally↔RS; MATRIX; secção das respostas; formadores (lista, sigla/nome); barra M4T; seletor novo; recuperação de submissões só nas Sheets; `?client=` mal codificado |
| 4 nov | Regras para `?client=` mal formado (propõe → confirma); Curadoria passa a separador das Definições; Definições → Passwords (sem mexer na Vercel); "Ler o Tally agora" valida sessão pela chave da base; arquivo reabre turma nova |
| 9–10 nov | Gravação automática das edições (sem botão Guardar; grava ao sair por link da app) |
| 23 nov | Pull do Tally em espelho 1:1: retira (e arquiva em `rse_responses_removidas`) o que foi apagado no Tally; proteção max(5, 20%) por form |

Manter: ao fechar trabalho, acrescentar 1 linha aqui e atualizar a §1 se surgir variável nova.
