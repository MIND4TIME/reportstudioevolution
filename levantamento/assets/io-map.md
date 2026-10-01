# Mapa de I/O — componente ReportStudio (pipeline surveys → relatórios)

> Levantado a partir do código em `m4t-op/` + `m4t-op-hub/migrations/` + `ReportStudio/`
> em 15 set 2026. **Só cobre o que é observável no repositório** — o estado vivo
> (Supabase, Tally, Google Sheets) está por confirmar: ver §10.

---

## 1. O que é este componente

O "ReportStudio" deixou de ser um site estático e passou a ser **uma fatia da app
`m4t-op`** (`github.com/MIND4TIME/opdashboard`, Next.js + Supabase, deploy Vercel).
A fatia é composta por:

- **ingestão** de respostas de surveys (Tally → Google Sheets → Supabase),
- **curadoria** dessas respostas (labels, títulos, perguntas de texto, arquivos, overrides),
- **entrega** dos relatórios (API JSON + UI HTML portada do ReportStudio original, com export PDF/PPTX),
- **derivados** (QUALIS: médias por formador/turma).

O resto da `m4t-op` (backlog de propostas, geração de links/QR, email de assessment,
participantes por Gmail/Drive/OpenRouter) **toca** este componente mas é discutível se
lhe pertence — ver ticket `07-fronteira-do-componente`.

---

## 2. Fluxo, de ponta a ponta

```
   ┌──────────────┐  ?client=IDENTIFIER
   │  m4t-op      │  gera link + QR
   │  /api/op/    │─────────────────────────┐
   │  generate    │                         ▼
   └──────┬───────┘                  ┌────────────┐   integração nativa   ┌───────────────┐
          │ grava                    │   TALLY    │──────────────────────▶│ Google Sheet  │
          ▼                          │  (form)    │                       │  (1 por form) │
   generated_links                   └─────┬──────┘                       └──────┬────────┘
   (Supabase)                              │ webhook                              │
                                           │ HMAC                                 │ Sheets API v4
                                           ▼                                      │ (leitura)
                              /api/webhooks/survey                                 │
                              (SÓ regista forms novos,                             │
                               NÃO grava respostas)                                │
                                           │                                       ▼
                                           ▼                        /api/op/sync-sheets  ← cron 06:30
                                     survey_forms  ◀────────────────  (diff por hash SHA-256)
                                                                                   │
                                                                                   ▼
                                                        survey_submissions + survey_responses
                                                                                   │
                        ┌──────────────────────────────┬─────────────────────────┬─┘
                        ▼                              ▼                         ▼
             /api/op/reports/data          /api/op/reports/{meta,             /api/op/qualis
             (formato flat = data.json)     text-questions-json,               (+ turma_info,
                        │                   archive, scope-overrides}           consultants)
                        ▼                              │                         │
            public/report/index.html ◀─────────────────┘                         ▼
            public/report/report.html                                    componente QualisView
            (ECharts + pdfMake + PptxGenJS)
                        │
                        ▼
                  PDF / PPTX no browser

   (ramo lateral)  TALLY REST API ──▶ /api/op/sync-formadores ──▶ Resource Guru ──▶ turma_info.formador
                                       cron 06:00
```

---

## 3. INPUTS

### 3.1 Externos (entram no sistema)

| Fonte | Como entra | Direção | Autenticação | Quem consome |
|---|---|---|---|---|
| **Tally — webhook** | `POST /api/webhooks/survey` | push | HMAC-SHA256 do corpo cru, header `tally-signature`, `TALLY_SIGNING_SECRET` | `app/api/webhooks/survey/route.ts` |
| **Tally — REST `/forms/{id}/submissions`** | pull, paginado 100/pág até `hasMore:false` | pull | Bearer `TALLY_API_KEY` | `lib/tallyApi.ts` → `sync-formadores`, `backfill-forms` |
| **Tally — REST `/forms`, `/workspaces`** | pull, paginado | pull | Bearer `TALLY_API_KEY` | `app/api/tally-forms/route.ts` (exclui workspace `/archive/i`) |
| **Google Sheets API v4** | leitura da sheet de cada form (`survey_forms.response_sheet_id`) | pull | OAuth Google (`GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI`), tokens em `gmail_tokens` | `lib/googleSheets.ts` → `sync-sheets`, `rebuild-from-sheets`, `reconcile-legacy`, `audit-sheets` |
| **Resource Guru API** | bookings/projects para descobrir formador | pull | OAuth, tokens em `resource_guru_tokens` (auto-refresh) | `lib/resourceGuru.ts` → `sync-formadores`, `reconcile-legacy` |
| **Vercel Cron** | `GET /api/op/sync-formadores` às 06:00, `GET /api/op/sync-sheets?commit=1` às 06:30 | push | — | `vercel.json` |
| **Browser (utilizador)** | painéis de admin disparam syncs e curadoria à mão | push | — | `SheetsSyncPanel`, `RgSyncPanel`, `TallyFormsImporter`, `Report*Admin` |
| *(adjacente)* **Gmail + Drive + OpenRouter** | anexos de participantes | pull | OAuth Google / `OPENROUTER_API_KEY` | `participantes/*` — **fora** do pipeline de relatórios |

### 3.2 A chave que cola tudo: `identifier`

- Gerado **uma única vez** em `app/api/op/generate/route.ts:156`:
  `` `${sigla} ${programa} ${turma} ${periodo}` `` → injetado como `?client=` no `fill_url` do form.
- Volta em cada submissão no hidden field `client` do Tally → coluna `client`/`cliente`/`identifier` da sheet
  → `survey_responses.client_raw` → dividido em `sigla` / `programa` / `turma`.
- **Nunca é digitado à mão** no fluxo novo. O histórico importado tem um 4.º token (`mai.25`);
  o fluxo novo deriva-o de `submitted_at` em `reports/data` quando falta.

### 3.3 Entradas de curadoria (o humano é o input)

`report_question_labels` (label + ordem por pergunta), `report_program_config` (título/subtítulo/locked/
skip_assessment_charts), `report_text_questions` (que perguntas abertas aparecem), `report_scope_overrides`
(exceções por cliente/programa/período), `report_archived_scopes` (o que se esconde), `turma_info.formador`
(preenchido à mão no QUALIS).

---

## 4. ARMAZENAMENTO — Supabase

Projeto configurado no `.env.local` local: `iisvudxjyuciuytlfiva` (o **clone de dev**; prod é `myvnjnvnthzxshxidnwu`).

**Do componente** (`m4t-op-hub/migrations/`):

| Tabela | Papel | Quem escreve |
|---|---|---|
| `survey_forms` | registo de forms: `programa`, `lingua`, `tipo`, `fill_url`, `response_sheet_id`, `tally_form_id` (unique), `webhook_token` | webhook (auto-registo), `/api/survey-forms` POST/PATCH, `TallyFormsImporter` |
| `survey_submissions` | uma linha por submissão: `identifier`, `respondent_id`, `submitted_at`, `raw_payload`, `row_hash`¹. Unique `(form_id, respondent_id, submitted_at)` | `sync-sheets`, `rebuild-from-sheets`, `reconcile-legacy` |
| `survey_responses` | **a tabela do relatório** — uma linha por *pergunta respondida*: `client_raw`, `sigla`, `programa`, `turma`, `section`, `lang`, `question`, `answer_value` (numérica) \| `answer_text` (aberta). Unique `(respondent_id, question, submitted_at)` | `sync-sheets`, `rebuild-from-sheets`, `reconcile-legacy`, `backfill-forms` (só `form_id`) |
| `report_question_labels` / `report_program_config` / `report_text_questions` / `report_scope_overrides` / `report_archived_scopes` | curadoria do relatório | as rotas `/api/op/reports/*` (via UI de admin) |
| `turma_info` | `sigla`+`programa`+`turma` → `formador`, datas de sessão | `sync-formadores` (RG), `/api/op/turma-info` (à mão) |
| `generated_links` | o link/QR gerado e o `identifier` que lá vai | `/api/op/generate`, `/api/op/send-assessment` |

¹ `row_hash` é lido e escrito pelo `sync-sheets` mas **não existe em nenhuma migration** de
`m4t-op-hub/migrations/` — foi adicionado à base a mão. Uma reposição da BD a partir das migrations
parte o sync.

**Partilhadas com a plataforma comercial** (lidas, não criadas aqui): `crm_empresas` (a `sigla` canónica),
`crm_propostas` (o `proposta_id` que liga resposta → proposta), `consultants` (code + cor do formador),
`email_envios`, `op_email_templates`, `op_participantes_pendentes`, `gmail_tokens`, `resource_guru_tokens`.

---

## 5. OUTPUTS

| Output | Onde | Formato | Consumidor |
|---|---|---|---|
| `GET /api/op/reports/data` | `app/api/op/reports/data/route.ts` | JSON **flat, idêntico ao `data.json`** antigo (`client`, `program`, `turma`, `client_info`, `Question`, `Answer`, `date_*`) | `public/report/*.html`, `ClientesView` |
| `GET /api/op/reports/meta` | idem `/meta` | config de programa + labels de perguntas | `report.html` |
| `GET /api/op/reports/text-questions-json` | idem | perguntas abertas por tipo/programa | `report.html` |
| `GET /api/op/reports/archive`, `/scope-overrides`, `/clients-programs`, `/config`, `/labels`, `/text-questions` | idem | CRUD de curadoria | painéis de admin |
| **UI do relatório** | `m4t-op/public/report/index.html` (588 l.) e `report.html` (1799 l.) | HTML estático servido pelo Next | browser |
| **PDF** | `report.html` via `html2canvas` + `pdfMake` (CDN) | ficheiro no browser | cliente final |
| **PPTX** | `report.html` via `PptxGenJS` 3.11 (CDN) | ficheiro no browser | cliente final |
| **Gráficos** | ECharts 5 (CDN) | canvas | — |
| `GET /api/op/qualis` | `app/api/op/qualis/route.ts` | médias de "FORMADOR/COACH" e "RECOMENDARIA?" por turma/cliente/formador/programa, filtradas por período | `QualisView` |
| **Links + QR de survey** | `/api/op/generate` | URLs `tally.so/r/XXX?client=...` | `BacklogCard` |
| **Draft de email** | `/api/op/send-assessment` | `{subject, body}` devolvido ao frontend, que abre o Gmail do utilizador | `BacklogCard` → `mail.google.com` |

**Nenhum output escreve para fora**: não há push para Tally, nem escrita nas Google Sheets,
nem envio de email pela API. O único write externo do projeto inteiro é `lib/drive.ts:updateFileBuffer`,
e pertence ao fluxo de participantes.

---

## 6. Os quatro caminhos de escrita em `survey_*` (e o que NÃO escreve)

| Rota | Quando | Escreve | Modo seguro |
|---|---|---|---|
| `sync-sheets` | cron 06:30 + botão | INSERT/UPSERT/DELETE por diff de hash SHA-256 por linha | **dry-run** sem `?commit=1` |
| `rebuild-from-sheets` | à mão | **apaga tudo** desse `form_id` e reinsere da sheet | dry-run sem `?commit=1` |
| `reconcile-legacy` | à mão | corrige as ~104 linhas `legacy-N` (form_id, identifier, submitted_at via RG) | dry-run |
| `backfill-forms` | à mão | atribui `form_id` às ~32k linhas importadas, por fingerprint das perguntas do Tally | dry-run |
| `audit-sheets` | à mão | **nada** — só compara Respondent IDs sheet vs Supabase | read-only |
| `webhooks/survey` | push do Tally | **só cria `survey_forms` novos.** Deixou de gravar respostas de propósito, para não haver dois caminhos de escrita a divergir da sheet | — |

Identidade de uma linha na sync: `(respondent_id, submitted_at)` normalizado — só `respondent_id`
não chega porque a sheet tem IDs repetidos com datas diferentes.

---

## 7. Agendamentos

`m4t-op/vercel.json`:
- `0 6 * * *` → `/api/op/sync-formadores` (Tally REST + Resource Guru → `turma_info`)
- `30 6 * * *` → `/api/op/sync-sheets?commit=1` (Sheets → `survey_*`)

Sem cron: `participantes/poll` corre ao abrir a home.

---

## 8. Segredos e variáveis

`TALLY_API_KEY`, `TALLY_SIGNING_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PROJECT_REF`, `GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI`,
`RESOURCE_GURU_CLIENT_ID/SECRET/REDIRECT_URI/ACCESS_TOKEN/ACCOUNT`, `OPENROUTER_API_KEY`,
`OPENROUTER_MODEL`, `PARTICIPANTES_GMAIL_LABEL`.

---

## 9. O legado que ainda está no disco

`~/Desktop/CLAUDE/ReportStudio/` — site estático congelado:
`data.json` (23 MB, 22 jun), `data-test.json`, `sheets-config.json` (12+ sheets listadas à mão),
`meta.json`, `text_questions.json`, `archived.json`, `trigger.json` (`updated_at` 11 jun 2025),
`index.html` (507 l.) e `report.html` (1557 l.) — as versões de que as de `m4t-op/public/report/`
descendem (+81 e +242 linhas). `training_report_script.html` é um stub vazio.
O produtor do `data.json` (Apps Script no Google) **não está no disco** — mas, segundo o que ficou
registado em set/2026, **ainda corre**: Tally → Google Sheet (tab `Pivoted`) → Apps Script diário às
**06:20 UTC** → `data.json` no repo `MIND4TIME/ReportStudio` → GitHub Pages. O Apps Script só **lê** as
sheets, nunca escreve.

Ou seja, **há dois pipelines vivos a ler as mesmas Google Sheets com 10 minutos de intervalo**:
o Apps Script às 06:20 UTC (alimenta o site estático) e o `sync-sheets` da `m4t-op` às 06:30
(alimenta o Supabase). A confirmar no ticket 05.

---

## 10. Pontos cegos — o que não se vê a partir do repositório

1. ~~Que forms do Tally existem hoje~~ → **levantado** em [tally-inventory.md](tally-inventory.md):
   37 forms, 5 workspaces, 2 274 submissões; os 8 verificados têm todos o hidden field `client`
   preenchido. **Continua por saber** quais têm webhook para `/api/webhooks/survey` e qual a Sheet
   ligada a cada um — o MCP do Tally não expõe integrações.
2. **`survey_forms.response_sheet_id` real**: quantos forms têm sheet e quantos ficaram a `null`
   (o webhook cria-os sem sheet, à espera que alguém cole o link). Um form sem sheet **não é sincronizado
   por nada** — as respostas dele não entram no relatório. → ticket 03.
3. **Confirmar que o Apps Script legado ainda corre** (registo de set/2026 diz que sim, às 06:20 UTC)
   e se o site em GitHub Pages ainda é aberto por alguém. → ticket 05.
4. **Qual o projeto Supabase em produção** para a m4t-op (o `.env.local` aponta ao clone de dev).
5. Contagens reais: linhas sem `form_id`, sem `submitted_at`, com identifier em branco
   (o `sync-sheets` conta `rowsBlankIdentifier` mas ninguém lê o contador). → ticket 06.

---

## 11. Tensões já visíveis no código

- **Duas filosofias opostas sobre a fonte de verdade.** `sync-sheets` diz que a Google Sheet é a fonte
  única e que o webhook foi desligado para não divergir. `sync-formadores` diz o contrário — lê o Tally
  ao vivo "sem passar por nenhuma cópia no Supabase" porque "o webhook ficou dias sem entregar".
  As duas estão em produção ao mesmo tempo. → ticket 04.
- **Migrations fora de sincronia com o código.** `survey_submissions.row_hash` existe no código e não
  nas migrations; ao contrário, `survey_forms.last_synced_at` (migration 012, a watermark) ficou na base
  e **zero código o lê** desde o refactor para diff por hash (commit `e76a28f`). Uma coluna morta, outra fantasma.
- **Comentário desatualizado**: `lib/tallyApi.ts` fala de "sync horária"; as crons são diárias.
- **`rebuild-from-sheets` é destrutivo** (apaga tudo do form antes de reinserir) e só está protegido
  pelo `?commit=1`. Não há confirmação nem backup.
- **A UI do relatório está duplicada**: `ReportStudio/report.html` e `m4t-op/public/report/report.html`
  divergiram 242 linhas. Se alguém editar a errada, perde o trabalho.
- **Trabalho manual nas Sheets que o Tally não tem.** Medido em set/2026: ~2.146 linhas que o Tally
  devolve sem cliente, 955 linhas de clientes que o Tally não conhece (SBOCK, SYSMEX), e clientes como
  ESTEVE (693), MCT (379), CTCP (264), BLIP (78), ADIDAS (39) cuja atribuição cliente/programa/turma
  **só existe na Sheet**, preenchida à mão. Qualquer pipeline que leia só do Tally perde isto.
- **O parsing do identifier confia no `\s` do JavaScript.** Há pelo menos um identifier em produção
  com o carácter de controlo U+0016 no lugar do espaço (`CTW CIO T7<SYN>jun. 26`, CIO assessment [EN])
  e outro com espaço a mais (`CTW CIO T8 set. 26`). O `\s` não apanha o primeiro: a turma fica ilegível.
- **A chave de `survey_responses` usa o texto da pergunta, não o id do Tally.** O TR avaliação [PT]
  — o form com mais respostas de todos — tem duas perguntas distintas com o label `00. Nome`;
  o `unique (respondent_id, question, submitted_at)` rejeita a segunda em silêncio.
- **Os 10 forms do workspace `archive` continuam abertos a respostas**, mas o `/api/tally-forms`
  exclui esse workspace da UI de importação.
- **As dependências do relatório vêm todas de CDN** (ECharts, pdfMake, html2canvas, PptxGenJS):
  o PDF/PPTX de um cliente depende de o `cdn.jsdelivr.net` estar de pé.
