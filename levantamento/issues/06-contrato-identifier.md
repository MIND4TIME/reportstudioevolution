# 06 — Contrato do identifier (`?client=`)

Type: grilling
Status: moved
Blocked by: 03

## Question

O `identifier` é a única chave que liga uma resposta a um cliente, programa e turma — e tem
pelo menos três formas em circulação:

- histórico importado: 4 tokens (`LTP &&PSCH COACHING mai.25`);
- fluxo novo (`/api/op/generate`): 3 tokens + período derivado de `data_inicio`;
- `reports/data` deriva o 4.º token de `submitted_at` quando falta.

**Confirmado no Tally (ticket 02):** os forms verificados enviam todos 4 tokens, mas **duas turmas
CTW/CIO tem o identifier corrompido** — uma com o caracter de controlo **U+0016** no lugar do espaco
(o `\s` do JS nao o apanha: a turma fica `T7<SYN>jun.`), outra com espaco a mais (`set. 26`, 5 tokens).
Nao vieram do `/api/op/generate`, que normaliza espacos — vieram de colagem a mao.

**Tambem confirmado:** o TR avaliacao [PT] tem duas perguntas com o mesmo label `00. Nome`, e a
chave `unique (respondent_id, question, submitted_at)` usa o **texto** da pergunta — a segunda
resposta e rejeitada em silencio. A chave devia usar o id da pergunta do Tally, nao o label?

Decidir:

1. Qual é a forma canónica, e o que acontece às linhas que não a seguem — nomeadamente se o parsing
   deve normalizar agressivamente (`\p{C}` e espaços a mais) em vez de confiar no `\s`.
2. Linhas com identifier em branco: o `sync-sheets` conta-as (`rowsBlankIdentifier`) e ninguém
   lê o contador. Ficam de fora do relatório em silêncio — é aceitável ou tem de falhar alto?
3. `respondent_id` repetido com datas diferentes já obrigou a chavear por
   `(respondent_id, submitted_at)`. A chave aguenta o próximo caso estranho, ou precisa de
   deixar de depender do Tally?
4. Quem é dono da correção quando o identifier está errado: a Sheet, o Supabase, ou o Tally?

## Moved

Transferido para [01 — Garantir o identifier na origem](../../issues/01-identifier-na-origem.md).

A Q1 decidiu corrigir na origem; o contrato do identifier passa a ser parte dessa decisão.
