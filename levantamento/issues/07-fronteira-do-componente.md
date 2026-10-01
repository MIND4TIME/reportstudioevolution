# 07 — Fronteira do componente

Type: grilling
Status: moved
Blocked by: 01

## Question

De que é que esta pasta passa a ser dona? O levantamento mostra três anéis:

- **Núcleo, sem dúvida**: `survey_forms`/`survey_submissions`/`survey_responses`, `sync-sheets`,
  `rebuild-from-sheets`, `reconcile-legacy`, `audit-sheets`, `backfill-forms`, `webhooks/survey`,
  `tally-forms`, `survey-forms`, `reports/*`, `public/report/*`.
- **Fronteira**: `qualis` + `turma_info` + `sync-formadores` (lê Tally e Resource Guru, escreve
  só `turma_info`) e `generate` (produz o `identifier` de que tudo depende, mas vive no backlog
  comercial).
- **Fora**: `participantes/*` (Gmail + Drive + OpenRouter), `email-templates`, `pastas`.

Onde se corta? A resposta decide o que o mapa cobre e o que fica por conta da plataforma
comercial — e, mais à frente, se isto pode ser extraído para repositório próprio como o
`kanban-op` foi.

## Moved

Transferido para [o mapa ReportStudio com input 100% automático](../../map.md).

A Q4 respondeu: repositório próprio, como o kanban-op. A fronteira deixa de ser 'o que esta pasta possui' e passa a ser 'o que o repo novo lê' — ticket 04 do mapa novo.
