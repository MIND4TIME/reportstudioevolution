# 05 — O que resta a correr do legado

Type: task
Status: moved

## Question

**Já se sabe** (registo de set/2026, a confirmar): o pipeline legado continua vivo —
Tally → Google Sheet (tab `Pivoted`) → Apps Script diário às **06:20 UTC** → `data.json` no repo
`MIND4TIME/ReportStudio` → GitHub Pages. O Apps Script só **lê** as sheets, nunca escreve.
O `sync-sheets` da `m4t-op` lê as mesmas sheets às 06:30 — dois pipelines, 10 minutos de intervalo.

Falta confirmar:

1. O trigger do Apps Script está mesmo ativo hoje, e o `data.json` do repo remoto tem data recente?
   (O snapshot local é de 22 jun e não serve para diagnosticar — usar o repo remoto via `gh`.)
2. O GitHub Pages do ReportStudio ainda é aberto por alguém, e por quem — ou já toda a gente usa
   a página da `m4t-op`?
3. O `trigger.json` (`updated_at` 11 jun 2025) ainda é atualizado por alguma coisa, ou é lixo?
4. O Apps Script lê exatamente as mesmas sheets que estão em `survey_forms.response_sheet_id`,
   ou o conjunto divergiu? (cruza com o ticket 03)
5. Há mais alguma coisa a escrever nessas sheets além do Tally e das mãos do Gonçalo?

HITL: só o Gonçalo vê o projeto Apps Script e o histórico das sheets.

## Moved

Transferido para [06 — O que resta a correr do legado](../../issues/06-legado-o-que-nao-se-toca.md).

Mesma pergunta, com propósito duplo: saber o que não se pode tocar enquanto durar a restrição de não afetar a produção.
