# Inventário vivo do Tally — 15 set 2026

Levantado por MCP do Tally (leitura apenas): `list_workspaces`, `list_forms`, `fetch_submissions`
(limit=1 por form, para ver o hidden field sem puxar o form inteiro).

## 1. Workspaces

| id | nome | forms | submissões |
|---|---|---|---|
| `woRxYN` | MIND4TIME **training** | 8 | 1 789 |
| `mee1Al` | MIND4TIME **adhoc** | 14 | 326 |
| `3jPQK1` | MIND4TIME **archive** | 10 | 116 |
| `wMOzzX` | MIND4TIME **TESTES** | 3 | 41 |
| `3EPyW4` | MIND4TIME **CJR** | 2 | 2 |
| | **total** | **37** | **2 274** |

Todos os 37 forms estão `PUBLISHED` e nenhum está `isClosed` — **incluindo os 10 do workspace
`archive`**, que continuam a aceitar respostas apesar de o `/api/tally-forms` os excluir da UI de
importação. Um form arquivado que receba uma resposta hoje entra no Tally e não aparece em lado nenhum.

## 2. Os 8 forms do núcleo (workspace `training`)

| form | id | submissões | hidden `client` |
|---|---|---|---|
| TR avaliação [PT] | `mRr0Oj` | 774 | OK — `LTP P365 T1 jul.26` |
| P365 assessment [PT] | `mDbe1p` | 578 | OK — `LEROY P365 T1 set.26` |
| TR evaluation [EN] | `nrYYyL` | 360 | **defeituoso** — `CTW CIO T8 set. 26` |
| P365 assessment [EN] | `3X9q2Y` | 32 | OK — `ESTEVE P365 T3 mai.26` |
| COLAB assessment [PT] | `3jgxA9` | 23 | OK — `LEROY COLAB365 T2 set.26` |
| TIMETALKS assessment [PT] | `3l2KyN` | 19 | OK — `CFA TT T1 set.26` |
| && avaliação [PT] | `NpQVkN` | 3 | não verificado |
| COLAB assessment [EN] | `3qgOb2` | 0 | **não verificável** (0 submissões) |

Verificados também fora do `training`: **CIO assessment [EN]** `nGkLXQ` (92, defeituoso) e
**EL ASSESSMENT [PT]** `9qkMNV` (22, OK — `CFA EL T1 set.26`).

**Nos 8 forms verificados, os 8 têm o hidden field `client` e em todos vinha preenchido.**
O formato é consistentemente de **4 tokens** (`SIGLA PROGRAMA TURMA mês.AA`) — o mesmo que o
`/api/op/generate` produz.

## 3. Dois identifiers corrompidos, ambos em turmas CTW/CIO

1. **CIO assessment [EN]** (`nGkLXQ`, jun/26): entre `T7` e `jun.` está o **carácter de controlo
   U+0016 (SYN)**, não um espaço. O `\s` do JavaScript **não** o apanha, por isso
   `client_raw.split(/\s+/)` devolve `["CTW", "CIO", "T7<SYN>jun.", "26"]` → a turma fica
   `T7<SYN>jun.` e nunca casa com nada.
2. **TR evaluation [EN]** (`nrYYyL`, set/26): `CTW CIO T8 set. 26` — espaço a mais depois de `set.`,
   logo **5 tokens** em vez de 4: a turma fica certa mas o período parte-se em dois.

Nenhum dos dois pode ter vindo do `/api/op/generate` (que constrói a string e normaliza espaços com
`.replace(/\s+/g, " ")`) — vieram de colagem à mão ou do gerador de links antigo. **São exatamente
as linhas que alguém tem de corrigir à mão na Google Sheet**, e explicam parte das ~2.146 linhas
sem cliente medidas em set/2026.

## 4. Outra armadilha: labels de pergunta duplicados

O **TR avaliação [PT]** (`mRr0Oj`, o form com mais respostas de todos) tem **duas perguntas
diferentes com o mesmo label `00. Nome`** (`xMe8Jy` e `zy0G0a`). O `survey_responses` tem
`unique (respondent_id, question, submitted_at)` e a chave usa o **texto** da pergunta, não o id do
Tally — se um respondente preencher as duas, a segunda resposta é rejeitada em silêncio.

## 5. O que não é observável por MCP

- **Configuração de webhooks por form.** O MCP do Tally não expõe integrações/webhooks — não há
  como saber daqui quais apontam para `/api/webhooks/survey`. Só no UI do Tally, por form.
- **Qual a Google Sheet ligada a cada form.** Idem — a integração não é exposta. O cruzamento tem
  de ser feito pelo lado do Supabase (`survey_forms.response_sheet_id`, ticket 03).
- **Se o hidden field `client` existe** nos forms sem submissões (`3qgOb2` COLAB [EN], `wzPB7a` MED+,
  `0QryMP` AGEAS TPA, `3q24O8` CJR financeiro): só com `load_form`, que custa ~30k tokens por form.

## 6. Forms por workspace (referência)

**training** `woRxYN`: TR avaliação [PT] 774 · P365 assessment [PT] 578 · TR evaluation [EN] 360 ·
P365 assessment [EN] 32 · COLAB assessment [PT] 23 · TIMETALKS assessment [PT] 19 ·
&& avaliação [PT] 3 · COLAB assessment [EN] 0

**adhoc** `mee1Al`: CIO assessment [EN] 92 · UX assessment [EN] 60 · XMAN assessment [EN] 38 ·
MKT avaliação [PT] 23 · EL ASSESSMENT [PT] 22 · APGEI 20 · MEETING S.O.S 20 · MCT SW @ 15 ·
FRICON intermediate 11 · FRICON COMPASS 10 · CIO assessment [PT] 5 · REINVENTION RETREAT '26 4 ·
REINVENTION DAY '25 4 · M4L COMPASS 2

**archive** `3jPQK1`: BLIP Workshop evaluation 41 · TR avaliação [PT] (CMP 2025) 26 ·
P365 ESTEVE avaliação [EN] 23 · BLIP Team Effectiveness 8 · CTCP - EL assessment 7 ·
&& avaliação [PT] (old) 6 · ADIDAS WS assessment [EN] 3 · COCKPIT PROJECT 2 · MED+ 0 · AGEAS TPA 0

**TESTES** `wMOzzX`: AVALIAÇÃO 39 · Inquérito 1 · CJR produção (draft) 1

**CJR** `3EPyW4`: CJR produção (draft) 2 · CJR financeiro (draft) 0
