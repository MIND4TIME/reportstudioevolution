# 03 — Estado real do Supabase

Type: task
Status: moved

## Question

Extrair da base o que o código não diz, e cruzar com o legado:

1. `survey_forms`: quantos forms, quantos com `response_sheet_id` preenchido, quantos a `null`.
   **Um form sem sheet não é sincronizado por nada** — as respostas dele não chegam ao relatório.
2. Cruzar esses `response_sheet_id` com as 12+ sheets listadas à mão em
   `ReportStudio/sheets-config.json`: quais sobrevivem, quais desapareceram, quais são novas.
3. Contagens em `survey_responses`: total, sem `form_id`, sem `submitted_at`, com `client_raw`
   vazio, com `client_raw` de 3 vs 4 tokens.
4. Confirmar qual o projeto Supabase de produção da `m4t-op` — o `.env.local` aponta ao clone
   de dev (`iisvudxjyuciuytlfiva`), não ao prod (`myvnjnvnthzxshxidnwu`).
5. Confirmar se `survey_submissions.row_hash` existe mesmo na base de produção (não há migration).

HITL: precisa de uma sessão do SQL editor do Supabase, ou de credenciais de leitura.
A sessão prepara as queries; o Gonçalo corre-as e cola o resultado.

## Moved

Transferido para [02 — Cobertura real do input hoje](../../issues/02-cobertura-real-do-input.md).

As mesmas contagens, agora com um propósito mais afiado: medir a distância a 100% de input automático.
