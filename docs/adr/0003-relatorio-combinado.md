---
status: accepted
---

# Relatório combinado: vários programas do mesmo cliente num só deck

Pedido de 11 dez 2026: um cliente com vários programas (ex.: CTW — CIO + DC + XMAN) recebe UM
relatório, em vez de um por programa. O relatório individual não muda.

**Forma.** Rota `/relatorio/combinado?sigla=CTW&p=CIO:T8 set. 26&p=DC&…`. Cada `p` é
`PROGRAMA:TURMA` (o nome da turma só é único dentro do programa — `T4` existe em DC e XMAN) ou só
`PROGRAMA` = todas as turmas, como o individual sem `turma=`. A ordem dos blocos é a da 1.ª
aparição do programa na URL; o seletor gera-a pela ordem da coluna Programa. Formato em
`lib/combinado.ts`.

**Deck.** Uma capa geral (TRAINING REPORT + "sigla — programas" + scope temporal de todas as
turmas) → por programa, um bloco = o relatório individual sem capa nem página final (tabelas
individuais, banner do programa com o seu scope e trainers, secções) → uma só página final. As
tabelas individuais ficam dentro do bloco do seu programa (antes do banner), não todas juntas
antes da capa — cada bloco lê-se como o individual.

**No ecrã, cada programa é uma secção colapsável** (começam fechadas; "Abrir todos"). Fechado =
altura 0, não `display:none`: as páginas ficam montadas, com layout (a paginação das perguntas
abertas mede alturas reais) e sem perder edições. O export abre todas antes de desenhar e repõe
depois.

**Um só componente.** `components/report/ProgramaDeck.tsx` é o deck de um programa (dados,
páginas, edição, gravação, painéis). `/relatorio` usa-o sozinho (página inteira, output igual ao
de antes); o combinado usa-o como bloco (`prop bloco`).

**Edições — cada bloco no scope do seu programa.** O bloco lê e grava `report_edits` com o mesmo
`scopeKey(sigla, programa, turmas)` do individual: editar no combinado ou no individual dá o
mesmo resultado. Os textos editados na capa/fim do individual (que o bloco não mostra) são
regravados tal e qual, para não se perderem. A capa e o fim gerais gravam num scope próprio:
`programa = "__combinado__"`, `turmas = ["CIO:T8 set. 26", …, "DC:*"]` (`*` = todas). Como o
`scopeKey` ordena as turmas, o conjunto identifica o combinado, a ordem dos programas não.
Rejeitado: um scope único para o combinado inteiro — as edições divergiriam do individual.

**Export.** O deck inteiro num só PDF/PPTX (`exportDeckPdf`/`exportDeckPptx` sem alterações de
lógica). Os `data-page-id` no DOM levam o prefixo do bloco (`b0/`, `b1/`… via
`DeckEditContext.prefixo`) para serem únicos; o `chartOf` do combinado tira o prefixo e pergunta
ao bloco. As chaves das edições (`data-edit-key`) não levam prefixo. Ficheiro:
`MIND4TIME Training Report CTW combinado <mês>.<aa>.pdf|pptx` (`nomeFicheiroCombinado`).
