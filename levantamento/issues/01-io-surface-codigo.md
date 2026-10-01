# 01 — Superfície de I/O no código

Type: research
Status: resolved

## Question

Que ligações existem, no código, entre o componente ReportStudio e tudo o resto?
Para cada rota, lib e tabela: o que entra, o que sai, em que direção, com que
autenticação, disparado por quem.

## Answer

Levantamento completo em [../assets/io-map.md](../assets/io-map.md).

Resumo:

- **8 sistemas externos** tocam o componente: Tally (webhook assinado + REST), Google Sheets
  API v4, Resource Guru, Vercel Cron, browser/admin, e — só no ramo adjacente de participantes
  — Gmail, Google Drive e OpenRouter.
- **13 tabelas no Supabase**, das quais 3 são o núcleo (`survey_forms`, `survey_submissions`,
  `survey_responses`) e 5 são curadoria do relatório (`report_*`).
- **4 caminhos de escrita** em `survey_*`: `sync-sheets` (cron), `rebuild-from-sheets`
  (destrutivo), `reconcile-legacy`, `backfill-forms`. Todos com dry-run por omissão.
- **O webhook do Tally já não grava respostas** — só auto-regista forms novos. A fonte das
  respostas é a Google Sheet de cada form.
- **Saídas**: `/api/op/reports/*` em formato flat idêntico ao antigo `data.json`,
  `public/report/{index,report}.html` (ECharts + pdfMake + PptxGenJS por CDN) que exportam
  PDF e PPTX no browser, e `/api/op/qualis`. Nada escreve para fora do sistema.
- **A chave que cola tudo** é o `identifier` (`SIGLA PROGRAMA TURMA [período]`), gerado uma
  única vez em `/api/op/generate` e injetado no `?client=` do Tally.

Tensões que o levantamento expôs (§11 do asset): duas filosofias opostas sobre a fonte de
verdade a correr ao mesmo tempo; `row_hash` no código sem migration e `last_synced_at` na
migration sem código; a UI do relatório duplicada e já divergente em 242 linhas.
