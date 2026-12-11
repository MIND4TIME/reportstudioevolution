# ReportStudioEvolution (ReportStudio novo) — HUMANS.md

> Ficha para humanos. **Atualizado:** 2026-11-22 · Atualizar quando o estado, uma plataforma ou um fluxo mudar.

## Num relance

| | |
|---|---|
| **Estado** | 🟢 Em produção desde 3 nov 2026 · código de produção no `main` |
| **Última alteração** | 2026-11-10 — gravação automática das edições do relatório; `INVENTARIO.md` |
| **Tipo** | Next.js 16 + Neon (base própria) + Supabase (só contrato de leitura) |
| **Onde corre** | Vercel `reportstudio-m4t.vercel.app` · repo privado `MIND4TIME/reportstudioevolution` (push para `main` → deploy) · local `npm run dev` |
| **Quem usa** | Gonçalo / equipa OP (password da app) |
| **Dados de clientes** | Sim (respostas de formandos, nomes de clientes) |

## Registo de alterações

> Mais recente primeiro. Cada alteração substancial (funcionalidade nova, plataforma ou fluxo novo, mudança de estado, automação) acrescenta uma linha aqui.

- **2026-12-11** — Perguntas equivalentes em PT e EN passam a contar como uma só métrica (ex.: TRAINER do formulário inglês + FORMADOR do português): uma barra com a média de todas as respostas, uma coluna na tabela individual, um bloco por pergunta aberta. Geridas em Definições → Equivalências PT/EN. E cada relatório pode sair todo em inglês (cabeçalhos, rótulos, subtítulo do banner) — escolha no topo do relatório ou por programa nas Definições; as respostas dos formandos ficam como foram escritas.
- **2026-12-11** — Respostas do histórico sem ID de submissão corrigidas: 710 linhas (190 envios, ex.: as 14 avaliações da CTW CIO T8 set. 26) não contavam no nº de respostas nem na tabela individual. ID recuperado do Tally (ou da parte da submissão que já estava na base). No ecrã inicial, cada programa escolhido passa a abrir e fechar, para se verem todos sem scroll.
- **2026-12-11** — Relatório combinado: com 2+ programas do mesmo cliente escolhidos, o seletor oferece "Ver relatório combinado" — um só relatório (capa geral, um bloco por programa — no ecrã em secções que abrem e fecham —, uma página final) e um só PDF/PPTX. "Ver N relatórios em separado" continua. Editar um bloco no combinado é o mesmo que editar o relatório individual desse programa (ADR 0003).
- **2026-12-09** — Resource Guru removido da app: ligação OAuth, sugestão de formador no relatório e no QUALIS, e as variáveis `RESOURCE_GURU_*`. As sugestões de "quem deu?" no QUALIS ficam só pelas perguntas e pelo relatório. As tabelas `rg_tokens` e `rg_recursos_apagados` ficam no Neon, sem uso.
- **2026-11-30** — Código de produção juntado ao `main` (incluindo o seletor de vários programas e períodos, que já estava em produção) e repo privado no GitHub ligado à Vercel: o deploy passa a ser por push para `main`.
- **2026-11-27** — Sugestão de formador (QUALIS) pesada por projeto/notas/proximidade; tabela `rg_recursos_apagados` para recursos apagados do RG.
- **2026-11-27** — QUALIS: sugestão de formador em cada linha, para validar com um clique.
- **2026-11-27** — QUALIS: sugestões de formador por turma (perguntas, relatório, Resource Guru) para escolher com um clique.
- **2026-11-27** — Novo separador **Definições → QUALIS** (`/curadoria/qualis`): gere as turmas da folha Cursos Todos — corrigir identificador, excluir, valores fixos, adicionar à mão (tabela `qualis_turmas`).
- **2026-11-27** — A rota do QUALIS devolve também as notas do Formador separadas por formador, quando a pergunta diz o nome (ex.: CFA EL).
- **2026-11-27** — A rota do QUALIS passa a respeitar a /curadoria: respostas corrigidas lá (ou sem `?client=`) contam para a turma corrigida.
- **2026-11-27** — Nova rota só de leitura `/api/qualis/medias` (com token próprio, fora da password) para o QUALIS buscar as notas de Formador e Recomendaria por turma. Em produção.
- **2026-11-23** — O pull diário do Tally passa a ser espelho 1:1: uma resposta apagada no Tally sai do ReportStudio no pull seguinte (fica arquivada, recuperável). Retirada a submissão de teste de APGEI_CPCECHO P365 T2.
- **2026-11-22** — Criada esta ficha HUMANS (estado, plataformas, fluxos, pendentes).
- **2026-11-01** — Base própria passa do Supabase para o Neon (ADR 0002)
- **2026-10-01** — Primeiro commit local (reorganização do workspace, 1 out 2026)

## Propósito

Gerar os **relatórios de assessment/evaluation de formação** que hoje o `m4t-op` produz — mesmo conteúdo, secções e
cálculos — mas com o input obtido **sem intervenção manual**: respostas puxadas do Tally, formador e datas
derivados do contrato (`turma_info`) ou corrigidos à mão, sem Google Sheets.

## Objetivo

Substituir o circuito antigo (Tally → Sheets → Apps Script → `m4t-op`) por um que corre sozinho, com relatórios
equivalentes (validado: 40 de 43 iguais; 3 diferem só no nome completo vs apelido).

## Plataformas — de onde lê e o que alimenta

| Plataforma | Direção | Para quê |
|---|---|---|
| Tally (API REST) | só lê | Respostas de todos os forms, pull diário |
| Neon `steep-feather-71057874` | lê/escreve | Base própria (`rse_*`, `report_*`) — igual em local e prod |
| Supabase `iisvudxjyuciuytlfiva` (produção do m4t-op) | só lê, só schema `rse_contract` | Contrato de leitura (4 views) |
| Vercel | aloja | App + cron diário 06:30 UTC (ingestão Tally) |
| PDF / PPTX (jspdf, pptxgenjs) | exporta | Relatórios |

## Fluxos

```mermaid
flowchart LR
  TL[Tally API] -->|"cron 06:30 · só depois do cutoff"| ING["/api/ingest/tally"]
  ING --> DB[(Neon rse_responses)]
  SB[Supabase m4t-op<br/>schema rse_contract] -->|só leitura| APP
  DB --> APP[App ReportStudio]
  CUR["/curadoria<br/>identificadores · overrides · textos"] --> DB
  APP --> SEL[Seletor Cliente → Programa → Período]
  SEL --> REL[Relatório<br/>assessment + evaluation] -->|export| OUT[PDF / PPTX]
```

## Regras que não se quebram

- **Nada pode afetar a produção do ReportStudio atual** (`m4t-op`): só leitura via `rse_contract`, nunca tabelas cruas.
- Formador/datas em falta nunca escondem uma turma — ficam "por confirmar".
- Ingestão por pull agendado, nunca webhook nem Sheets.

## Pendentes

- Backfill do histórico parte 2 (~5 483 linhas só na Sheet) — precisa dos dados da Sheet do Gonçalo.
- Edições versionadas + "Ver original" (ADR 0002).
- Apagar o projeto Supabase antigo `wljjwudodkcyibhrurqi`.

## Ligações

`m4t-op` (produção antiga, fonte do contrato) · `ReportStudio` (gerador antigo em HTML)

## Ler mais

`SESSION_INDEX.md` (no branch de produção está mais atual) · `map.md` · `CONTEXT.md` · `docs/adr/` · `INVENTARIO.md` (branch)
