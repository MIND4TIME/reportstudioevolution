# SESSION_INDEX.md

Mapa denso de arranque — ler primeiro. Para as decisões e o porquê, ver [map.md](map.md) (esforço
de planeamento wayfinder, concluído) e [CLAUDE.md](CLAUDE.md).

## O que é isto

ReportStudio novo: gera os relatórios de assessment/evaluation que hoje o `m4t-op` produz, com o
input obtido sem intervenção manual. Planeamento fechado em `map.md`; isto é a fase de construção.

## Stack

Next.js 16 (App Router) + React 19 + TypeScript strict + Tailwind v4 + Supabase. Convenções
completas em `M4T_STACK_CONVENTIONS.md`.

## Estado atual (15 set 2026)

| Peça | Estado |
|---|---|
| Scaffold do repo (template M4T) | ✅ Feito. `npm run build`/`dev` validados. |
| Base própria — projeto Supabase dedicado (`wljjwudodkcyibhrurqi`) | ✅ Criado, `eu-west-1`, free tier. |
| Contrato de leitura (`04`) | ✅ Implementado. Schema `rse_contract` em `iisvudxjyuciuytlfiva`, 4 views, testado ponta a ponta via cliente separado. |
| Ingestão sem Sheets (`08`) | ✅ **Ligado** (`RSE_INGEST_ENABLED=true`, 21 set 2026). Filtro de deduplicação (`submitted_at > rse_meta.historico_cutoff`) validado — 820 linhas novas gravadas sem duplicar as 28 448 do `05`. **Sem cron ainda** — só corre quando alguém chama `GET /api/ingest/tally` à mão; agendamento real só faz sentido depois do deploy (fora de scope, só local por agora). |
| Migração do histórico (`05`) — parte 1 (o que já estava no Supabase) | ✅ Gravado: 28 448 linhas, 2 006 respondentes em `rse_responses` (`tally` 24 333 · `sheet_manual` 15 · `legacy` 4 100). Cutoff fixo em `rse_meta.historico_cutoff` = `2026-09-14T16:29:11Z`. |
| Migração do histórico (`05`) — parte 2 (backfill do buraco ~5 483 linhas só na Sheet) | ⬜ **Por fazer — precisa do Gonçalo depositar os dados da Sheet.** Não é a mesma coisa que a parte 1. |
| Formador/datas, correção pontual (`03`) | ✅ Ecrã construído em `/curadoria` (22 set 2026) — duas secções: identificador por resolver (corrige `rse_responses` diretamente) e formador/datas (override em `rse_turma_overrides`, nunca escreve no contrato). Banner do `/relatorio` já mostra formador/período por turma. **Falta:** ninguém ainda percorreu a fila — 4 381 linhas de identificador e as turmas sem `formador` no contrato continuam por resolver, só que agora há onde o fazer. |
| UI do relatório (`02`/`07`) | ✅ Construída e validada no browser com dados reais (ESTEVE — P365, o scope de referência do `07`). Seletor (`/`) + relatório (`/relatorio`): banner, Training Assessment/Evaluation (global + por turma), perguntas abertas, tabela de avaliações individuais com "Média da turma". Sem export PDF/PPTX ainda — só leitura em ecrã. |

## Duas bases de dados — não confundir

Este repo fala com **dois projetos Supabase diferentes**, propositadamente:

| | Projeto | Papel | Cliente em `lib/supabase.ts` |
|---|---|---|---|
| **Base própria** | `wljjwudodkcyibhrurqi` (nome "reportstudioevolution") | Vazia à partida. Onde vivem as tabelas próprias deste repo — curadoria, ingestão do `08`. `NEXT_PUBLIC_SUPABASE_*` | `supabase` / `getSupabase()` |
| **Contrato de leitura** | `iisvudxjyuciuytlfiva` (dashboard "M4T-DEV" — é a produção real do m4t-op) | Só leitura, só schema `rse_contract`. `RSE_CONTRACT_SUPABASE_*` | `contractDB()` |

**Nunca as trocar.** Escrever na base própria é seguro; escrever (ou sequer ler `public.*`) na do
contrato viola a restrição dura do mapa.

## Contrato de leitura — como usar

```ts
import { contractDB } from "@/lib/supabase";
const { data } = await contractDB().from("survey_responses").select("...").limit(n);
```

`contractDB()` já aponta para o schema `rse_contract` do projeto de produção — não chamar
`.schema(...)` outra vez. Views disponíveis (SQL em `supabase/rse_contract/001_create_contract_schema.sql`):
- `rse_contract.survey_responses` — respondent_id, submission_id, submitted_at, sigla, programa, turma, client_raw, section, lang, question, answer_value, answer_text
- `rse_contract.turma_info` — sigla, programa, turma, formador, sessao_inicio, sessao_fim, ano
- `rse_contract.consultants` — code, name, color, active
- `rse_contract.crm_empresas` — sigla, nome

Rota de referência: `app/api/respostas/route.ts` (filtros sigla/programa/turma, `limit` obrigatório).

**Manutenção:** se a `m4t-op` mudar o esquema de `public.*` por baixo destas views, ninguém aqui é
avisado automaticamente (disciplina, não enforcement — decisão do `04`). Se uma rota começar a
falhar, confirmar primeiro se a view ainda bate com `public` antes de assumir bug no código novo.

## Produção real — nunca confiar no rótulo

`iisvudxjyuciuytlfiva` (dashboard rotulado "M4T-DEV") é a produção real do m4t-op — é lá que o
contrato de leitura vive. `myvnjnvnthzxshxidnwu` (dashboard "FLOWISE") **não tem nada a ver com
este esforço** — está pausado por defeito e tem dados de um CRM/agente de vendas próprio (tabelas
`crm_pessoas`, `daily_calls`, `weekly_cold_calls_lists`, etc.). Foi acordado brevemente a 15 set
2026 para inspeção e voltou a ser pausado sem alterações. Ver `CONTEXT.md` § Produção real.

## Restrição dura (herdada do mapa)

Nada aqui escreve em `public.*` nem afeta o pipeline Tally→Sheets→Apps Script/`sync-sheets` da
produção atual. Este repo só lê.

## Armadilha conhecida: limite de 1000 linhas do Supabase

Qualquer `.select()` sem `.range()`/`.limit()` explícito só devolve as primeiras 1000 linhas —
com `rse_responses` a passar de 29k, isto já escondeu clientes inteiros do seletor em silêncio
(sem erro, só dados a menos, ordem arbitrária de quem "sobrevive"). Toda a rota que lê
`rse_responses` na íntegra (não filtrada a um sigla+programa) tem de paginar em loop com
`.range(from, from+999)` até `data.length < 1000` — ver `app/api/report/scope/route.ts` ou
`app/api/migrate/historico/route.ts` como referência. Verificar isto primeiro sempre que uma
rota nova parecer devolver "menos do que devia" sem erro nenhum.
