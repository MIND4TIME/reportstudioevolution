# 02 — Cobertura real do input hoje

Type: task
Status: resolved

## Question

Quanto falta, em número, para os 100%? O inventário do output fixou **8 campos obrigatórios**:
`sigla`, `programa`, `turma`, período, `section`, `question`, `answer_value|answer_text`,
`submission_id`. A pergunta é que fatia das submissões já os traz todos **sem nenhuma mão humana**.

Extrair do Supabase (e cruzar com o Tally onde fizer sentido):

1. Total de linhas em `survey_responses`; quantas com `sigla` nula ou vazia; `programa`; `turma`.
2. Quantas sem período utilizável (`client_raw` sem 4.º token **e** `submitted_at` nulo).
3. Quantas com `section` que não contém `assessment` nem `evaluation`.
4. Quantas com `answer_value` e `answer_text` ambos vazios (descartadas em silêncio pelo relatório).
5. Quantas sem `submission_id`.
6. Quantas com `client_raw` que não parte em 4 tokens por `\s+` — e quantas contêm caracteres de
   controlo (`\p{C}`). Mede a dimensão real do problema U+0016.
7. `survey_forms`: quantos forms, quantos com `response_sheet_id`, quantos a nulo.
8. Confirmar qual o projeto Supabase em produção (o `.env.local` da `m4t-op` aponta ao clone de dev
   `iisvudxjyuciuytlfiva`; o prod é `myvnjnvnthzxshxidnwu`).

**Só leitura.** Nenhuma query escreve — restrição dura do mapa.

HITL: a sessão prepara o SQL, o Gonçalo corre-o no editor do Supabase e cola o resultado.
Herdado do mapa anterior (`03 — Estado real do Supabase`), agora com um propósito mais afiado.

## Answer

**Pergunta 8 primeiro, porque muda tudo o resto: o projeto de produção não é o que o mapa assumia.**
`myvnjnvnthzxshxidnwu` ("FLOWISE" no dashboard) está **INACTIVE** — não é a produção do m4t-op, é
outra coisa, provavelmente reaproveitada ou obsoleta. Quem serve dados reais agora é
`iisvudxjyuciuytlfiva` (rotulado "M4T-DEV" no dashboard, mas é isso que o live em
`qualisdashboard.vercel.app` lê — confirmado por cruzamento: "Pedro Pinto" aparece na tabela
`consultants` desse projeto e no ecrã QUALIS ao vivo). A rotulagem no dashboard Supabase está
desatualizada; **o nome do projeto não é o papel do projeto**. Corrigida a memória global sobre isto.

Nota lateral: dois projetos Vercel apontam ao mesmo repo `MIND4TIME/opdashboard` — `m4t-op`
(domínio `m4t-op.vercel.app`) está a dar erro "Supabase env vars not set" (não configurado), e
`opdashboard` (domínios `qualisdashboard.vercel.app`, `opdashboard-three.vercel.app`) é o que está
realmente vivo. Se alguém for atrás do `m4t-op.vercel.app` a pensar que é a app em produção, está
a olhar para o projeto errado.

Todas as queries abaixo correram contra `iisvudxjyuciuytlfiva`, só leitura, 15 set 2026.

| # | Métrica | Valor |
|---|---|---|
| 1 | Total de linhas em `survey_responses` | **28 448** |
| 1 | `sigla` nula/vazia | 4 366 |
| 1 | `programa` nulo/vazio | 4 366 |
| 1 | `turma` nula/vazia | 4 381 |
| 2 | Sem período utilizável (sem 4.º token **e** `submitted_at` nulo) | 4 100 |
| 3 | `section` sem `assessment`/`evaluation` | 0 |
| 4 | `answer_value` e `answer_text` ambos vazios | 1 703 |
| 5 | Sem `submission_id` | 710 |
| 6a | `client_raw` que não parte em 4 tokens por `\s+` | 8 106 |
| 6b | `client_raw` com caracteres de controlo | 15 |
| 7 | `survey_forms` total | 24 |
| 7 | `survey_forms` com `response_sheet_id` | 12 |
| 7 | `survey_forms` sem `response_sheet_id` (nulo) | 12 |

**Cobertura real (as 8 condições ao mesmo tempo):** **23 394 / 28 448 = 82,2%** já chegam completas
ao relatório sem nenhuma mão humana. Os **17,8% que faltam** (5 054 linhas) falham sobretudo em
`sigla`/`programa`/`turma` vazios (4 366, quase todas coincidentes — é o mesmo `client_raw` em
branco a falhar em cascata) e em `client_raw` mal partido em 4 tokens (8 106, um universo mais largo
que inclui casos com sigla/turma preenchidas mas período ilegível).

`section` a 0 é positivo: nenhuma linha se perde por esse campo — o problema está todo a montante,
no `client_raw`.

Metade dos forms (12 de 24) não tem `response_sheet_id` — essas respostas não entram em lado
nenhum hoje (io-map §10.2). Vale a pena o ticket seguinte medir quantas submissões isso representa,
não só quantos forms.

**Observação para o `06`:** o mapa fala em "~32k linhas" de histórico; a tabela tem hoje 28 448.
Não investiguei a diferença — pode ser normal (o ~32k era uma estimativa de outro ponto do pipeline,
ex. linhas na Sheet antes de dedup) ou pode ser sinal de rows perdidas. Fica anotado, não resolvido.
