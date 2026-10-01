# 02 — Superfície viva do Tally

Type: research
Status: resolved

## Question

O que existe hoje, do lado do Tally, que o repositório não mostra?

- Que forms existem, em que workspaces, e quantas submissões tem cada um.
- Quais têm o hidden field `client` (sem ele, a resposta entra sem `identifier` e não
  aparece em nenhum relatório).
- Quais têm webhook configurado para `/api/webhooks/survey`.
- Quais estão no workspace `archive` (o `/api/tally-forms` exclui-os).
- Que forms do Tally **não** têm entrada correspondente em `survey_forms`.

Acesso: MCP do Tally já ligado nesta máquina (`list_workspaces`, `list_forms`, `load_form`,
`fetch_submissions`). Leitura apenas — não gravar nem guardar nada no Tally.

## Answer

Levantamento em [../assets/tally-inventory.md](../assets/tally-inventory.md) (15 set 2026).

- **37 forms em 5 workspaces**, 2 274 submissoes. O nucleo sao os 8 do workspace `training`
  (1 789 submissoes, 79% do total); `adhoc` tem 14, `archive` 10, e ha ainda `TESTES` e `CJR`.
- **Todos os 37 estao PUBLISHED e nenhum esta fechado** — incluindo os 10 do `archive`, que o
  `/api/tally-forms` esconde da UI de importacao. Uma resposta nova num form arquivado entra no
  Tally e nao aparece em lado nenhum.
- **Dos 8 forms verificados por submissao, os 8 tem o hidden field `client` e preenchido**, no
  formato de 4 tokens `SIGLA PROGRAMA TURMA mes.AA` — o mesmo que o `/api/op/generate` produz.
- **Dois identifiers corrompidos**, ambos CTW/CIO: um com o caracter de controlo **U+0016** no
  lugar do espaco (o `\s` do JS nao o apanha, a turma fica ilegivel), outro com um espaco a mais
  (`set. 26`, 5 tokens). Nenhum pode ter vindo do `generate` — vieram de colagem a mao.
- **O TR avaliacao [PT]** (o form com mais respostas) tem **duas perguntas com o label `00. Nome`**;
  como a chave de `survey_responses` usa o texto da pergunta, a segunda resposta e rejeitada em silencio.
- **Nao observavel por MCP**: webhooks por form e a Google Sheet ligada a cada form — o MCP do Tally
  nao expoe integracoes. Tem de vir do lado do Supabase (ticket 03) ou do UI do Tally.
