# 04 — Fonte de verdade das respostas: Sheets ou Tally?

Type: grilling
Status: moved
Blocked by: 02, 03

## Question

O código tem duas filosofias opostas a correr em produção ao mesmo tempo:

- `sync-sheets` diz que **a Google Sheet é a fonte única** e que o webhook foi desligado de
  propósito para não haver um segundo caminho de escrita a divergir.
- `sync-formadores` diz o contrário: lê o **Tally ao vivo** "sem passar por nenhuma cópia no
  Supabase", porque o webhook "ficou dias sem entregar sem ninguém reparar".

Qual fica? A decisão arrasta tudo o resto: se for o Tally, as Sheets deixam de ser precisas e
`sync-sheets`/`rebuild-from-sheets`/`audit-sheets`/`reconcile-legacy` desaparecem; se forem as
Sheets, o `sync-formadores` deve passar a ler do Supabase e o `TALLY_API_KEY` fica só para o
importador de forms.

**A restrição já está medida** (set/2026), e é decisiva: as Sheets **não são um sink passivo, são
fonte de verdade**. ~2.146 linhas que o Tally devolve sem cliente, 955 linhas de clientes que o Tally
não conhece (SBOCK, SYSMEX), e clientes como ESTEVE (693), MCT (379), CTCP (264), BLIP (78) e
ADIDAS (39) cuja atribuição cliente/programa/turma só existe na Sheet, preenchida à mão pelo Gonçalo
quando o hidden field `client` vem vazio do Tally.

Portanto o Tally **não pode** ser a fonte única sem se perder esse trabalho. A pergunta real não é
"Sheets ou Tally?" mas: **onde é que a atribuição manual passa a viver** — continua na Sheet
(e o Supabase é sempre um espelho), ou passa para a `m4t-op` (uma UI para atribuir cliente/programa/turma
a respostas órfãs, e a Sheet deixa de ser precisa)? E, se passar, como se migra o que já lá está sem
o perder.

## Moved

Transferido para [04 — Como o repo novo lê sem tocar na produção](../../issues/04-ler-sem-tocar-na-producao.md).

A ronda de grilling respondeu metade: corrige-se na origem (Q1) e o novo vive em repo próprio (Q4). O que sobra — de onde o novo lê — é o ticket 04 do mapa novo; quando a Sheet morre passou a fog (cutover).
