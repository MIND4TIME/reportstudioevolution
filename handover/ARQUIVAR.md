# Arquivar

**Arquivar = congelar, não apagar.** Os repos ficam na conta `MIND4TIME`
(que vai para o sucessor) em modo só leitura. As BDs exportam-se e só depois
se apagam, **sempre com confirmação tua.**

| Item | Ação |
|---|---|
| `CockpitProject` | GitHub → Archive |
| `n8nworkflows` | GitHub → Archive. **Confirmar de quem é a instância n8n** e se ainda corre algum workflow. Se correr, não é arquivo: é M4T. |
| `training-reports` (público), `traing`, `trainingctt2` | Passar a privado e depois Archive |
| `report`, `reportm4t` (públicos) | Passar a privado e depois Archive |
| `kanbanboard`, `Kanban_Board`, `kanban-saas` | Archive |
| `claude`, `conductor-playground`, `Cloudseasionsclaud` (público), `reporttesting` (público) | Privado (os públicos) e Archive |
| `teamdashboardnotion` | Já está arquivado |
| Neon `KANBAN_BOARD` (`broad-wildflower-56134439`) | Sem uso desde julho. `pg_dump` e apagar. |
| Neon `checklists` (org gerida pela Vercel) + pasta `checklist-semanal` | `pg_dump` e apagar (remover a integração na Vercel) |
| Pasta `combina` (Supabase) | Zip da pasta. Confirmar se o projeto Supabase dela ainda existe. |
| Neon `kanban-op` (`aged-heart-20942391`) | O Quadro vai só como código. A BD tem dados M4T (Inbox, emails, RG): `pg_dump` para o arquivo M4T e apagar **depois** de o Quadro pessoal estar a correr noutra BD. |
| Supabase `wljjwudodkcyibhrurqi` | Já marcado para apagar no RSE. Confirmar que nada o usa. |

Os dumps vão para o Drive partilhado da M4T, não para o teu disco pessoal.

## Feito a 30 nov 2026
- Arquivados no GitHub (e privados): CockpitProject, n8nworkflows, training-reports, traing,
  trainingctt2, report, reportm4t, kanbanboard, Kanban_Board, kanban-saas, claude,
  conductor-playground, Cloudseasionsclaud, reporttesting. timeallocation passou a privado (sem arquivar).
- Efeito: os sites GitHub Pages de training-reports e reporttesting estão offline (404), e o de
  reportm4t vai pelo mesmo caminho. A conta é grátis e o grátis não serve Pages de repos privados.
  Para reverter: tornar público de novo.
- **Ficou público de propósito: ReportStudio.** Está em produção: o Apps Script faz commit do
  `data.json` todos os dias e os relatórios são servidos por https://mind4time.github.io/ReportStudio/.
  Passá-lo a privado desliga os relatórios. Nota: o `data.json` tem dados de clientes e está
  acessível a quem tenha o URL. Só fica resolvido quando o ReportStudioEvolution substituir o circuito antigo.
- Dumps feitos (ver abaixo). KANBAN_BOARD apagado. Por apagar, sempre com confirmação: checklists, kanban-op.

## BDs e pastas — estado a 30 nov 2026 (fim do dia)

> **Linha vermelha:** nunca apagar, suspender nem mudar de sítio o Neon `steep-feather-71057874` nem o Supabase `iisvudxjyuciuytlfiva` (ReportStudio, m4t-links e QUALIS dependem deles). Ver `CRITICO.md`.

Dumps em `Desktop/CLAUDE/dados/arquivo-bds-2026-11-30/` (fora de git), com `SHA256SUMS.txt`.
Formato `pg_dump -Fc` (restaurar com `pg_restore -d <url> <ficheiro>.dump`) + `.schema.sql` legível.
Verificação: `pg_restore --list` e contagem de linhas por tabela no dump = `count(*)` na BD.
**Destino proposto no Drive M4T:** Drive partilhado M4T › `m4t IT/handover GF/arquivo-bds-2026-11-30/` (igual ao `SUCESSOR.md`)
(só os dumps Neon M4T; os zips `combina` e `checklist-semanal` são pessoais e não vão para lá).

| Item | Uso (hosts nos `.env*` locais + atividade) | Dump | Apagado? |
|---|---|---|---|
| Neon `KANBAN_BOARD` (`broad-wildflower-56134439`) | Nenhum `.env` aponta para ele. **BD vazia (0 tabelas)**, compute nunca ativo desde 30 jul. | ✅ 872 B, 0 tabelas (vazia, confere) | ✅ **Apagado a 30 nov 2026** com o teu OK (recuperável no Neon até 7 dez) |
| Neon `checklists` (`mute-frost-73821490`, org gerida pela Vercel) | **Em uso:** o projeto Vercel `checklists-gf` (`api/state.js`) lê e escreve lá; última escrita 6 nov, última leitura 23 nov. A branch tem bloqueio "vercel production branch": apaga-se removendo a store/integração na Vercel, não pelo Neon. Apagar desliga a versão pública da checklist (o artefacto claude.ai não depende dela). | ✅ 38 KB, 11 tabelas (`checklist_state` 1, `checklist_backups` 16 + `neon_auth` vazio) | ⏳ **Aprovado a 2 dez** (desligar `checklists-gf` e apagar). Dados sem alterações desde o dump (última escrita 6 nov). Bloqueado: a API Vercel dá 403 e o Neon recusa ("organization is managed by Vercel"); falta fazer no painel da Vercel → Storage → `checklists` → Settings → Delete, e projeto `checklists-gf` → Settings → Pause/Delete |
| Pasta `checklist-semanal` | — | ✅ `pasta-checklist-semanal.zip` (sem node_modules; testado). Inclui `CHAVE-checklists.txt`. | Pasta mantém-se |
| Neon `kanban-op` (`aged-heart-20942391`) | **Em produção:** é o `DATABASE_URL` do kanban-op (Vercel); última entrada na inbox hoje 16:17. | ✅ 209 KB, 20 tabelas (inbox 754, tasks 253, envios 178…) — **snapshot de 30 nov; refazer no dia de apagar** | ❌ Não. Só depois de o Quadro pessoal correr no Neon pessoal (ver `PESSOAL.md`, ainda por criar) |
| Pasta `combina` | Não há projeto Supabase: só `.env.local.example` vazio, nenhum URL `*.supabase.co` no código; dados em `localStorage`. | ✅ `pasta-combina.zip` (sem node_modules/.next; testado) | Nada a apagar |
| Supabase `wljjwudodkcyibhrurqi` | Projeto vivo (responde 401). Só aparece em `ReportStudioEvolution/.env.local` (`NEXT_PUBLIC_SUPABASE_URL`) e worktrees, usado apenas por `scripts/copy-supabase-to-neon.mjs` (cópia única de 1 nov, validada por hash). A app não o usa. | ❌ Sem dump: precisa da password da BD (no painel Supabase). Os dados já estão no Neon `reportstudioevolution`. | ⏳ apagas tu no painel Supabase, se quiseres dump antes dá-me a connection string |

**Achado:** `kanban-op/.env.local` tem `DATABASE_URL_OLD` (e `.env.neon`) a apontar para
`ep-wandering-rice-aex8q99l` (us-east-2), que **não está em nenhuma das duas orgs Neon** visíveis —
outra conta, ou já apagado. Não tratado.

## comdashboard (30 nov 2026)
Só código: bundle em `dados/arquivo-codigo-2026-11-30/` · GitHub arquivado · Vercel e Supabase `myvnjnvnthzxshxidnwu` a apagar pelo Gonçalo (sem dump). Ver `comdashboard.md`.
