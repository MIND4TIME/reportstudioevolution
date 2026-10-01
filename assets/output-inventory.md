# Inventário de output do relatório (ReportStudio / m4t-op)

> Levantado a partir de `m4t-op/public/report/{index,report}.html`,
> `m4t-op/app/api/op/reports/*/route.ts`, `public/report/meta.json` e
> `public/report/text_questions.json`. Complementa o `io-map.md`.
> Objetivo: saber o que o relatório produz hoje e de que inputs depende,
> para decidir o que é obrigatório num sistema de recolha automática.

## 1. Ecrãs e secções, por ordem

### 1.1 `index.html` — seletor (não faz parte do output)

Não produz relatório: é o formulário que define o *scope*. Carrega
`GET /api/op/reports/data` inteiro para o browser e deriva as listas dos dados.

| Zona | O que é | Campos usados |
|---|---|---|
| Lista "Cliente" | checkboxes de `client` distintos, ordem alfabética | `client` |
| Lista "Programas" | `program` distintos do cliente selecionado (`clients[0]`) | `client`, `program` |
| Lista "Data" | `client_info` distintos, ordenados cronologicamente por `mês.AA` | `client`, `program`, `client_info` |
| Bloco dinâmico por programa | **Formador** (texto livre), **Início** e **Fim** (`input[type=month]`), **Turmas** (checkboxes) | `turma` para as opções; os restantes são input manual |
| Botões de arquivo | arquivar cliente / programa / período → `POST /api/op/reports/archive` | — |
| "Ver Relatório" | copia `localStorage.filters` → `localStorage.reportFilters` e navega | — |

O botão só ativa com ≥1 cliente **e** ≥1 programa **e** ≥1 período.
Há código morto comentado (`renderTextQuestions`) para escolher perguntas
abertas no seletor — hoje essa escolha vive na BD.

### 1.2 `report.html` — o relatório

Ordem real de construção em `build()` (linhas 1120-1389):

| # | Página | Quando aparece |
|---|---|---|
| 1 | **Tabelas de avaliações individuais**, uma por turma, para todos os programas | sempre que existam linhas `evaluation` no scope (são os primeiros slides) |
| 2 | **Hero / capa** — "TRAINING REPORT" + scope temporal | uma por programa |
| 3 | **Banner do programa** — título, subtítulo, Scope Temporal, Trainers | uma por programa |
| 4 | **Capa de secção** — "TRAINING ASSESSMENT" / "TRAINING EVALUATION" | sempre, 2 por programa (mesmo sem dados) |
| 5 | **Gráfico Global** da secção | só se a secção tiver >1 turma e existirem valores numéricos |
| 6 | **Gráfico por turma** | 1 por turma, exceto se `skip_*_charts` (config ou override) |
| 7 | **Páginas de perguntas abertas** | 1..N por pergunta (paginação automática por altura) |
| 8 | **Página de Resumo** (opcional) | criada à mão, inserida antes da página de texto |
| 9 | **End page** — logo + www.mind4time.com | uma, no fim de tudo |

## 2. Blocos e campos do JSON que consomem

Payload de `/api/op/reports/data` (uma linha por pergunta respondida):
`"Submission ID"`, `"Respondent ID"`, `"Submitted at"`, `client_raw`,
`client_name`, `program_id`, `turma`, `client_info`, `Question`, `Answer`,
`client`, `program`, `question`, `value`, `section`, `lang`.

| Bloco | Campos lidos | Notas |
|---|---|---|
| Filtro base de todas as páginas | `client`, `program`, `client_info`, `turma` | `f.clients.includes(d.client) && d.program===prog && f.clientInfos.includes(d.client_info) && (!selTur.length || selTur.includes(d.turma))` |
| Separação assessment/evaluation | `section` | `String(section).toLowerCase().includes('assessment'\|'evaluation')` — substring, não igualdade |
| Gráfico de barras (vertical, assessment) | `question`, `value` | média por `question`; eixo Y fixo 1–5 |
| Gráfico horizontal (evaluation, default) | `question`, `value` | eixo X fixo 1–5 |
| Agrupamento por turma | `turma` | `groupBy(numeric,'turma')` |
| Rodapé "NÚMERO DE RESPOSTAS" | `"Submission ID"` (via `normalizeId`) | conta IDs distintos |
| Tabela de avaliações individuais | `"Submission ID"`, `question`, `value`, `turma` | nomes extraídos de respostas de texto |
| Páginas de perguntas abertas | `section`, `question`, `value` | lista de perguntas vem da BD (curadoria) |
| Banner | `program` (chave para `meta.titles`) | título/subtítulo da config, não do survey |

**Campos do payload que o relatório nunca lê:** `lang`, `Question`, `Answer`,
`client_raw`, `client_name`, `program_id` (só `meta.titles.program_id`),
`"Respondent ID"`, `"Submitted at"`. O `lang` é servido mas não altera nada —
todos os rótulos fixos do relatório estão em PT/EN hardcoded.

## 3. Cálculos

| Cálculo | Fórmula / regra | Onde |
|---|---|---|
| Média por pergunta | `soma(values)/n`, `.toFixed(1)` | `computeAverages` (l. 425) |
| Ordem das barras | asc. por `sort_order` da pergunta, fallback `9999` | `computeAverages` |
| Cor da barra (vertical) | `<3` → `#EA3323`; `<4` → `#27828C`; senão `#4CC9C4` | `createBarChart` |
| Cor da barra (horizontal) | `>=5.0` → `#4CC9C4`; senão `#2d9da1` | `createEvaluationChart` |
| Cor uniforme | evaluation em modo vertical usa `#6A99D0` para todas | `createBarChart(uniform)` |
| Escala | fixa 1–5 nos dois eixos; valores fora saturam | — |
| Nº de respostas | `new Set(rows.map(normalizeId)).size` — submissões distintas, global ou por turma | l. 1200 / 1261 |
| Média do participante | média das respostas numéricas dessa submissão, 1 decimal | `collectParticipantEvalData` |
| Média por pergunta (rodapé da tabela) | média das respostas dos participantes listados | `createParticipantTablePage` |
| Média global da tabela | **média das médias dos participantes** (não média de todas as respostas) | idem |
| Normalização de barra no PPTX | `norm = clamp((avg-1)/4, 0, 1)` | `renderChartSlideEditable` |
| É numérico? | `/^\d+(\.\d+)?$/.test(String(value).trim())` | l. 1209 |
| É texto? | `isNaN(+value)` | l. 1358 / 1363 |

Não existem percentagens, medianas, desvios, NPS, nem comparação entre períodos
ou entre clientes. A única comparação é **Global vs. turma** dentro do mesmo scope.

### Bugs de cálculo encontrados

1. **`sort_order` não funciona.** `/api/op/reports/meta` devolve a chave
   `"sort order"` (minúsculas, com espaço), mas `createSortMap` (l. 396) procura
   `sortOrder`, `SORT ORDER` ou `sort_order`. Resultado: o mapa de ordem fica todo
   `undefined`, todas as perguntas ficam com peso `9999` e a ordenação curada não
   tem efeito — a ordem efetiva é a ordem de aparição nos dados. O mesmo se
   aplica ao `meta.json` estático legado.
2. **Respostas vazias desaparecem dos dois lados.** `value === ""` falha o regex
   numérico *e* falha `isNaN(+"")` (porque `+"" === 0`), portanto não entra nem
   nos gráficos nem nas páginas de texto. Silencioso.
3. **Uma resposta de texto que seja só um número vai parar ao gráfico.**

## 4. Export PDF e PPTX

| | PDF | PPTX |
|---|---|---|
| Biblioteca | `html2canvas` 1.4.1 + `pdfMake` 0.2.7 (+ `vfs_fonts`) | `PptxGenJS` 3.11.0 |
| Formato | páginas como **imagem** PNG, `scale:2`, 1920×1080 px | layout custom `REPORT_16_9` 10×5.625 in, texto e formas **nativos** |
| Secções incluídas | todas as `.page` visíveis e não apagadas | todas as `#report .page` visíveis |
| Renderers | — | tabela de participantes → gráfico → texto → hero/banner → fallback genérico |
| Limites | — | máx. 18 barras por gráfico (`chartData.slice(0,18)`) |
| Nome do ficheiro | `MIND4TIME Training Report <mês>.<AA>.pdf` a partir de `f.ends[primeiro programa]`, fallback `2025-05` | idem, `.pptx` |
| Fonte | a do HTML (Roboto via Google Fonts) | `Roboto` declarado; se não existir na máquina, o PowerPoint substitui |

**Dependências locais de branding** (em `m4t-op/public/report/`):
`logo-branco.png` (header e heros), `logo-verde.png` (banner),
`hourglass-bg.png` (hero e end page), `assessment-bg.png`, `evaluation-bg.png`.
No PPTX as imagens são convertidas por canvas a partir do `<img>` do DOM — se a
imagem não tiver carregado (`imgEl.complete` falso) é **omitida em silêncio**.

Ficheiros presentes mas **não usados** por nenhum dos dois HTML: `Logo3.png`,
`endpage-bg.png`, `colab365-banner.png`, `p365-banner.png`.

**Dependências de rede:** ECharts 5, PptxGenJS (jsdelivr), html2canvas e pdfMake
(cdnjs), Roboto (Google Fonts). Sem internet, não há relatório nem export.

## 5. Campos de input mínimos e comportamento quando vêm vazios

| Campo (origem `survey_responses`) | Onde é usado | Se vier vazio/nulo |
|---|---|---|
| `sigla` → `client` | filtro base, lista de clientes, overrides, arquivo | Linha **nunca entra** em nenhum relatório (nenhum filtro a inclui). No seletor aparece uma entrada em branco. Sem erro. |
| `programa` → `program` | filtro base, bloco por programa, `meta.titles` | Linha **ignorada**. Se o programa não tiver config, o banner usa o próprio id como título. |
| `turma` | agrupamento dos gráficos e das tabelas, checkboxes de turma | Não parte: cria um grupo com chave vazia → gráfico com **título em branco** e checkbox em branco no seletor. |
| `client_raw` (4.º token) **ou** `submitted_at` → `client_info` | filtro de período, arquivo, overrides | Se faltarem os dois, `client_info = ""` → a linha não aparece na lista "Data" e é **excluída** do relatório. |
| `section` | separa assessment/evaluation | Se não contiver "assessment" nem "evaluation", a linha **não entra em nenhuma secção** — nem gráfico nem texto. Silencioso. |
| `question` | chave de agregação e rótulo da barra | Com `null` cria um grupo `"null"`; barra sem rótulo utilizável. |
| `answer_value` / `answer_text` → `value` | gráficos (numérico) e páginas de texto | Vazio → descartado pelos dois ramos (ver bug 2). Numérico fora de 1–5 → barra satura. |
| `submission_id` → `"Submission ID"` | contagem de respostas e tabela individual | Contagem colapsa para 1 (Set de `""`). Na tabela, o participante é **ignorado**; se todos forem vazios, `collectParticipantEvalData` devolve `null` e **não há tabela nenhuma**. |
| `submitted_at` | só para derivar `client_info` quando falta o 4.º token | ver acima |
| `respondent_id`, `lang` | — | **não são lidos** pelo relatório |

Nenhum destes casos produz erro visível: o relatório gera-se na mesma, apenas
com menos páginas ou com títulos vazios. O único erro duro é a falha de rede a
`/api/op/reports/data` (o `index.html` faz `alert('Erro ao carregar dados.')`;
o `report.html` rebenta sem mensagem, já que `meta` e `data` não têm `.catch`).

## 6. O que o relatório mostra e NÃO vem do survey

| Elemento | Origem | Default se faltar |
|---|---|---|
| **Formador / "Trainers"** | input de texto livre no `index.html` (`f.trainers`) | `"N/A"` — nota: existe `turma_info.formador` no QUALIS, mas o relatório não o usa |
| **Início / Fim → "Scope Temporal"** | `input[type=month]` manuais | string vazia; o nome do ficheiro cai para `2025-05` |
| **Título e subtítulo do programa** | `report_program_config` (`titulo`, `subtitulo`) | título = id do programa; subtítulo = "" |
| **`locked`** | `report_program_config` | `false` → gráficos editáveis e perguntas abertas sem curadoria (mostra todas) |
| **`skip_assessment_charts` / overrides `skip_*`** | `report_program_config` + `report_scope_overrides` | `false` |
| **Rótulos curtos das barras** | `report_question_labels.label` | mostra o texto integral da pergunta no eixo |
| **Ordem das perguntas** | `report_question_labels.sort_order` | ineficaz hoje (bug 1) |
| **Que perguntas abertas aparecem** | `report_text_questions` + `text_questions_*` dos overrides | se não `locked` e sem override, mostra **todas** as perguntas de texto |
| **Arquivo (o que desaparece)** | `report_archived_scopes`, filtrado já na API `/data` | nada arquivado |
| **Cores das barras** | escolha manual, `localStorage.barColorMap` por `chartId`+rótulo | cores por limiar |
| **Largura das barras, orientação, perguntas selecionadas, rótulos de sessão** | ajustes manuais no browser, só em memória | 30 px vertical / 35 px horizontal; evaluation horizontal |
| **Apagar páginas / criar Resumo / editar qualquer texto** | `contenteditable` + botões flutuantes | perde-se ao recarregar |
| **Textos fixos hardcoded** | no HTML | "TRAINING REPORT", "CORPORATE TRAINING", "TRAINING ASSESSMENT", "TRAINING EVALUATION", "Assessment"/"Avaliação", "www.mind4time.com", "Avaliações Individuais", "Média da turma", "NÚMERO DE RESPOSTAS", "Participante N" |
| **Imagens de branding** | ficheiros locais em `public/report/` | slide/página sem logo ou sem fundo |
| **`subtitle_en`** | existe em `report_program_config` e é servido em `meta.titles.SUBTITLE` | **nunca usado** pelo `report.html` |

Notas adicionais:
- O estado entre o seletor e o relatório viaja por `localStorage` — abrir
  `report.html` diretamente produz um relatório vazio (só a end page).
- O nome do participante na tabela individual é reconstruído por *matching* de
  perguntas ("nome"/"name", "primeiro nome"/"first name", "último nome"/"last
  name"); se nada bater, usa `Participante N`.

## Campos obrigatórios

Sem qualquer um destes, a linha de resposta não chega ao relatório ou a página
correspondente sai vazia:

1. **`sigla`** (cliente) — sem ela a linha é invisível.
2. **`programa`** — sem ele a linha é invisível.
3. **`turma`** — sem ela o gráfico da turma fica sem título e a tabela sem
   identificação.
4. **Período**: `client_raw` com 4.º token `mês.AA` **ou** `submitted_at` válido
   — sem nenhum dos dois a linha é excluída.
5. **`section`** contendo `assessment` ou `evaluation` — qualquer outro valor
   remove a linha de todas as secções.
6. **`question`** — chave de agregação e rótulo.
7. **`answer_value`** (numérico 1–5) **ou** **`answer_text`** não vazio — string
   vazia é descartada em silêncio.
8. **`submission_id`** — necessário para a contagem de respostas e para a tabela
   de avaliações individuais.

Obrigatórios **fora do survey** para o relatório ficar apresentável:
`report_program_config` do programa (título/subtítulo/locked),
`report_question_labels` (rótulos curtos), `report_text_questions` (quando
`locked`), o **formador** e as **datas de início/fim** (hoje escritos à mão), e
as 5 imagens de branding locais.
