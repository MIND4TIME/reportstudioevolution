# 03 — Formador e datas sem mão

Type: task
Status: resolved

## Question

A Q5 decidiu que o formador e as datas passam a ser derivados, não escritos. Hoje são dois campos
de texto no `index.html` (`Formador` livre, `Início`/`Fim` em `input[type=month]`) e vão para o
banner do relatório; o default é `"N/A"`.

A automação **já existe e não está ligada**: o cron `sync-formadores` (06:00) cruza submissões do
Tally com bookings do Resource Guru e preenche `turma_info.formador`, `turma_info.sessao_inicio` e
`sessao_fim`. O relatório nunca lê nada disso.

Levantar e decidir:

1. **Cobertura de `turma_info.formador`**: para quantas turmas com respostas existe formador? Para
   quantas ficou nulo, e porquê (a sync só tenta turmas sem formador, e o matching depende do nome
   do cliente bater com a sigla e da data exata da sessão).
2. **Cobertura de `sessao_inicio`/`sessao_fim`** — o `ROADMAP.md` do `m4t-op-hub` diz que ficaram
   sem uso no filtro de período do QUALIS. Estão preenchidas ou é campo morto?
3. **Quando o Resource Guru não sabe**: cai para quê? `"N/A"` como hoje, o `submitted_at` da
   primeira resposta, ou a turma não entra no relatório?
4. **Co-formadores e substituições**: uma turma com dois formadores, ou com troca a meio, cabe num
   campo só?
5. **O seletor passa a confirmar**: mostra o que o sistema sabe e deixa corrigir, ou nem isso?

## Answer

Levantamento contra `iisvudxjyuciuytlfiva` (produção real, ver `02`), cruzando turmas distintas
(`sigla`+`programa`+`turma`) que têm respostas em `survey_responses` com `turma_info`:

| # | Métrica | Valor |
|---|---|---|
| 1 | Turmas com respostas | 125 |
| 1 | Com linha em `turma_info` | 92 |
| 1 | Sem linha nenhuma em `turma_info` | 33 |
| 1 | Com linha mas `formador` nulo | 6 |
| 1 | **`formador` preenchido** | **86/125 = 68,8%** |
| 2 | `sessao_inicio`/`sessao_fim` preenchidos | **49/125 = 39,2%** (sempre os dois juntos, nunca um sem o outro) |
| — | Casos de co-formador hoje (`,`/`/`/`&`/" e " no campo `formador`) | **0** |

Bem mais baixa que a cobertura de conteúdo (`02`: 82,2%) — o `sync-formadores` claramente fica para
trás do volume de turmas novas, ou o matching (nome do cliente + data exata da sessão) falha mais
do que se pensava.

**Decisões (grilling, 15 set 2026):**

3. **Fallback quando o RG/`turma_info` não sabe: nunca esconde, marca por resolver.** Coerente com
   o `01` (identifier): a turma entra sempre no relatório; sem formador/datas confirmados, o banner
   mostra "por confirmar" em vez de `N/A`, e alimenta a mesma lógica de pendentes com aviso ativo
   que o `01` já desenhou para o identifier. Não há dois mecanismos de "por resolver" — é um só.
4. **Co-formadores: fora de scope, campo de texto livre como hoje.** Zero casos observados não
   justifica desenhar estrutura de lista agora. Se aparecer um caso real, resolve-se manualmente
   pontualmente via correção no seletor (ver decisão 5) — sem migração de schema.
5. **O seletor mostra e deixa corrigir.** Exibe o que o sistema derivou (formador, datas); permite
   substituir antes de gerar o relatório. A correção fica registada como **override humano**, não
   como fonte automática — não deve ser confundida com uma correção em `turma_info`/Resource Guru
   nem contaminar a próxima sync.
