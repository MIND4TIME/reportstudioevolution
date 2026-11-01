---
status: accepted
---

# Base própria no Neon; edições do relatório versionadas, sem guardar ficheiros exportados

A base própria (`wljjwudodkcyibhrurqi`, Supabase free tier) ocupa um dos poucos slots gratuitos do
Supabase do Gonçalo sem usar nada específico do Supabase: só `.from().select()` em 7 rotas
server-side — sem auth, storage, realtime nem RPC. O SQL em `supabase/rse_app/` é Postgres puro.

Decidimos **mover a base própria para o Neon** (free tier) para libertar o slot do Supabase. O
contrato de leitura (`iisvudxjyuciuytlfiva`) **não muda** — é a produção da `m4t-op`, continua no
Supabase e continua só leitura (ADR 0001). Custo aceite: desvio das convenções M4T (que fixam
Supabase), reescrever as 7 rotas para SQL via `@neondatabase/serverless`, migrar ~29k linhas com
`pg_dump`/`pg_restore`. Ganho lateral: desaparece o limite de 1000 linhas por `select` do PostgREST.

Na mesma conversa (1 nov 2026) ficou decidido como se guardam as edições do relatório:

- **Abre sempre na edição mais recente.** Cada gravação é uma linha nova (`report_edits`: scope,
  JSON das edições, quem, quando) — append-only, nunca sobrescreve.
- **Botão "Ver original"** = o relatório gerado só a partir dos dados, sem edições. Não se guarda —
  é sempre regenerável.
- **Não se guarda o .pptx/.pdf exportado.** O Gonçalo não precisa de cópia exata do que foi
  entregue; reexportar a partir da última edição chega. Por isso não há storage de ficheiros (nem
  Drive, nem Blob) — tudo cabe no free tier do Neon.

Isto substitui o estado em `localStorage` do relatório atual (um dos bugs listados no `map.md`).
