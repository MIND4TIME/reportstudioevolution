# Handover — restantes itens M4T

Investigado a 30 nov 2026. As apps principais (m4t-links, opdashboard, comdashboard,
ReportStudioEvolution, registos-com-ai) têm handover próprio nesta pasta.

## 1. Repos que não têm app em produção

| Repo | O que é | Onde vive | Ação |
|---|---|---|---|
| `MIND4TIME/ReportStudio` | Legado (HTML estático + Apps Script + GitHub Pages). **Referência de paridade** do ReportStudioEvolution. | `~/Desktop/CLAUDE/ReportStudio` | Passar a privado. Se o GitHub Pages ainda servir relatórios, confirmar antes. |
| `MIND4TIME/registos-com` + pasta `REGISTOS COM` | Página original da Atividade Comercial. | `~/Desktop/CLAUDE/REGISTOS COM` | Vai com a conta GitHub. |
| `MIND4TIME/fernanda` (privado) | **Projeto** da Fernanda P365 (assistente IA da metodologia M4T): `AGENTS.md`, `fontes/`, `projeto/`, `trabalho/`. | Clone em `~/Desktop/CLAUDE/MLM/fernanda` | **O clone local tem 2 commits por enviar** e 5 ficheiros novos em `pasta/` por commitar. Push só com o teu OK. |
| `MIND4TIME/fernanda-ip` (privado) | **Pacote publicado** da Fernanda (o "IP"): `00-instrucoes.md`, `AGENTS.md`, glossário, livros 1–5, cursos online, EMBA, P365 — o que se carrega no ChatGPT/Claude/NotebookLM. Gerado por `MLM/scripts/compilar.py --fernanda`. | Clone em `~/Desktop/CLAUDE/MLM/Fernanda_IP` | **3 commits por enviar** (última publicação 12 nov). Push só com o teu OK. |
| `MIND4TIME/timeallocation` (**já privado**) | Página HTML estática de alocação de tempo (`ds/ ic/ mt/ pp/` + `index.html`). Último push 11 jun 2026. | Só no GitHub (sem clone local). Deploy Vercel `project-eorzg.vercel.app` | Nada a mudar na visibilidade. Vai com a conta GitHub e Vercel. |

**Pasta "m4t Fernanda AI" — encontrada.** Está no Drive partilhado
`1. MIND4TIME SERVER 2025 / m4t IT / m4t Fernanda AI` e **abre nesta máquina** via Google Drive
for desktop (`~/Library/CloudStorage/GoogleDrive-goncalofidalgo@mind4time.com/Shared drives/…`).
Tem uma cópia do pacote publicado (`00-instrucoes.md`, `AGENTS.md`, `carregar/`), `entrada/`,
`registo/`, o plano da PoC (`fernanda-poc-plano-projeto-v2.html`) e `perguntas-para-a-liliana.md`.
Ao lado: `m4t IT/4i 202610 MLM` e `m4t IT/m4t RECORDINGS`. Como é um Drive partilhado da M4T,
o sucessor só precisa de ser membro do Drive partilhado — não há nada a mover.

A conversão de fontes (MLM) corre num **LaunchAgent** desta máquina
(`com.m4t.fernanda-converter`, vigia `MLM/fontes/01 entrada/`, whisper.cpp local). No Mac do
sucessor tem de ser reinstalado; neste desliga-se com
`launchctl bootout gui/$(id -u)/com.m4t.fernanda-converter`.

## 2. Pastas locais (`~/Desktop/CLAUDE`)

| Pasta | Tamanho | O que é | Notas para a entrega |
|---|---|---|---|
| `AGENTE COM` | 1 MB | Agente comercial (scaffold Next.js, parado) | `.env.local` (OpenRouter) fica de fora. `.scratch/linkedin-*` tem os teus contactos LinkedIn → fora. |
| `GESTÃO COM` | 4,5 MB | Agente que documenta o sistema comercial (`painel.html`) + skill `crm-m4t` (Asana) | Ativo. |
| `com` | 181 MB | Fluxo de propostas (`proposal_builder.py`, templates, preços) | `.env` (SerpAPI, Notion, OpenRouter) fica de fora. |
| `CRM-RELACIONAL` | 636 MB → **~5 MB** | CRM local (Next.js + SQLite) com organigramas de clientes | 556 MB são `node_modules`, 76 MB `.next`. `data/crm.db` + 4 backups vão (dados de clientes M4T). |
| `asana-crm` | 5 MB | UI sobre o Asana (só planeamento) | — |
| `OP` | 14 MB | Gestão de projeto; `OP/modelos` = motor dos reports de sprint | Sem git. |
| `QUALIS` | 2 MB | Apps Script das médias por turma | Script ainda por instalar na Sheet. |
| `MLM` | 146 MB | Conversão de fontes da Fernanda | `.env` (OpenAI) fica de fora. Ver os commits por enviar acima. |
| `dados` | **2,9 GB** | Dados de clientes fora do git: `m4t COM` (2,4 GB), `ANALISYS OP` (523 MB), `AI assistant` | Boa parte são cópias (`… copy`) de pastas que já estão no Drive M4T. `backups/kanban-op-old-*` vai para o arquivo M4T, não aqui. |
| `wayfinder-estrutura`, `-gestao-op`, `-mr-daf` | <1 MB | Mapas de estrutura M4T | — |
| `cerebro-m4t` | 64 MB | Base de conhecimento M4T + conductor MCP | **9 worktrees** com branches por juntar (`fc-01…05`, `wayfinder-forma-de-agir`, `wayfinder-sumarios`, 2 `research/*`). Os branches vão no `.git`; o que não estiver commitado nos worktrees perde-se. |
| `radar-relacoes` | 1 MB | Radar de relações (Gmail, Calendar, LinkedIn) | Corre em `~/Library/Application Support/radar-relacoes/` com 3 LaunchAgents `com.goncalofidalgo.radar-*`. `artefacto/` tem dados das tuas relações → fora. |
| `linkedin-conectar-ext` | 1 MB | Extensão Chrome "Convites M4T LinkedIn" (bookmarklet + zip para a Web Store, não publicada) | Publicar exige conta developer na Chrome Web Store. |
| `linkedin-publicacoes` | <1 MB | Radar LinkedIn antigo (absorvido pelo radar-relacoes) | — |
| `m4t-starter` (`~/.claude/m4t-starter` é um symlink) | <1 MB | Templates e convenções da stack M4T | Inclui a `.env.local.example` (sem valores). |
| `HUMANS.md` + `projetos-HUMANS.html` | — | Índice de projetos | — |

Todos os repos locais acima **não têm remote** (só vivem neste disco) e quase todos têm
alterações por commitar. O zip/cópia leva o `.git`, por isso o histórico vai junto.

### Plano de empacotamento — aprovado e feito a 30 nov 2026

**Copiado** para o Drive M4T `1. MIND4TIME SERVER 2025/m4t IT/handover GF/`: 5 943 ficheiros,
3,7 GB. Verificado depois da cópia: zero `.env`/`settings.local.json`, zero `node_modules`,
`.next`, `.pglite`, worktrees, `radar-relacoes/artefacto`, `linkedin-caminhos` ou gravações.
O Google Drive for desktop sobe-a em segundo plano. Se mudares alguma pasta, volta a correr o
script com `--apply`: só copia o que mudou e não apaga nada no destino.

Script: [`empacotar-m4t.sh`](empacotar-m4t.sh). Por omissão **só simula**.

- **Destino recomendado: Drive partilhado M4T**, `1. MIND4TIME SERVER 2025/m4t IT/handover GF/`.
  Fica na M4T, com o acesso que a M4T controla, ao lado da "m4t Fernanda AI". Não é envio para
  fora. Alternativa: `--zip` gera `~/Desktop/handover-m4t-AAAA-MM-DD.zip` para entregares à mão.
- **Fica de fora:** `.env*` (exceto `*.example`), `.clasprc.json`, `settings.local.json`,
  `node_modules`, `.next`, `.pglite`, `.vercel`, `__pycache__`, `.venv`, `.DS_Store`,
  `.claude/worktrees`.
- **Dados pessoais teus, fora:** `AGENTE COM/.scratch/linkedin-caminhos` e `linkedin-conectar`
  (URNs e convites), `radar-relacoes/artefacto/` (estado das tuas relações). Os dados do
  radar em `~/Library/Application Support/radar-relacoes/` não estão no pacote.
- **Gravações fora:** `MLM/fontes/arquivo/*.mp4|mov|m4a` (~7 GB, 4 vídeos de reuniões) já
  estão no Drive em `m4t IT/m4t RECORDINGS/PROCESSADOS`. Sem esta exclusão o pacote tinha 11,5 GB.
- **Simulação de 30 nov:** 7 711 ficheiros, **3,7 GB** (2,9 GB são `dados/`). Nenhum `.env`,
  `node_modules`, worktree nem dado pessoal na lista. Só passam as `.env*.example` (sem valores)
  e os metadados `.git/worktrees` (o sucessor corre `git worktree prune`).
- **Depois de copiar:** o script procura `.env` e `node_modules` que tenham escapado.

## 3. Skills Claude M4T

| Skill | Onde está | Preso a ti |
|---|---|---|
| `crm-m4t` (versão **Notion**) | Plugin na tua conta claude.ai (`plugin_01FQDa9x…`, criado por ti); cópia sincronizada em `~/.claude/skills/synced/…/crm-m4t` | IDs de 4 BDs Notion (`4b6ca5d1…`, `50fcf30d…`, `57bf0941…`, `ffa4bbf0…`) — são do workspace Notion; servem se o sucessor tiver acesso. |
| `crm-m4t` (versão **Asana**, a atual) | `~/Desktop/CLAUDE/GESTÃO COM/skills/crm-m4t` (não instalada) | O teu gid Asana `1206335815387772` como "GF"; projeto `1218147603047686`; os comentários saem em nome de quem está autenticado. |
| `brand-m4t` | Plugin na tua conta claude.ai (`plugin_01Aiqkd4…`) | Nada. |
| `sprint-report-m4t` | Plugin na tua conta claude.ai (`plugin_01VzdM9Z…`) | "o Gonçalo", `~/Desktop/CLAUDE/OP/` e `OP/modelos/motor/`. |
| `posts-mkt-m4t` | `~/.claude/skills/posts-mkt-m4t` | `~/Desktop/CLAUDE/cerebro-m4t/empresa/posts-mkt.md` e `vozes-linkedin.md`. |
| `rg-bookings` | `~/.claude/skills/rg-bookings` | ID do conector Resource Guru da tua conta claude.ai (`mcp__4fafb7ca-…`), que já não é o ligado hoje. `scripts/rg-bookings.sh` é um stub (TODO). |
| `m4t-new` | `~/.claude/commands/m4t-new.md` (comando, não skill) | `~/.claude/m4t-starter/`; fala em "Gonçalo". |
| `linkedin-caminhos` | `~/.claude/skills/linkedin-caminhos` | O teu LinkedIn (Chrome com sessão) e o teu 1.º grau; `AGENTE COM/.scratch/linkedin-caminhos/ids.json`; memória `linkedin-ligacoes-ggm`. |
| `linkedin-conectar` | `~/.claude/skills/linkedin-conectar` | O teu LinkedIn; `AGENTE COM/.scratch/linkedin-conectar/convites.csv`. |
| `linkedin-pessoas` | `~/.claude/skills/linkedin-pessoas` | Artefacto `claude.ai/artifact/YVjxYBpf6o9C8x58AuZLmG` (Radar de Relações, na tua conta); a tua voz (`vozes-linkedin.md` secção GF, `voz-goncalo.md`); `~/Library/Application Support/radar-relacoes/`. |
| `linkedin-publicacoes` | `~/.claude/skills/linkedin-publicacoes` | Artefacto `claude.ai/artifact/6TdGZSCja3JoQv25RNJEVS`; `voz-goncalo.md`; `AGENTE COM/.scratch/…/estado.json`; `CRM-RELACIONAL/data/crm.db`. |
| `radar-relacoes` | `~/.claude/skills/radar-relacoes` | O teu Gmail (`goncalofidalgo@`), Calendar e mensagens LinkedIn; LaunchAgents `com.goncalofidalgo.*`. Diz "projeto pessoal". |

**Como entregar:** as 3 que são plugins (`crm-m4t` Notion, `brand-m4t`, `sprint-report-m4t`)
copiam-se da pasta `synced` e o sucessor carrega-as na conta claude.ai dele. As outras copiam-se
de `~/.claude/skills/` para o `~/.claude/skills/` dele. Nas que dizem "o Gonçalo", trocar o nome;
nas `linkedin-*` e `radar-relacoes` **os artefactos claude.ai não passam** — o sucessor cria os
dele na primeira corrida.

## 4. Contas e chaves

| Serviço | Onde é usado (fora das apps) | Sucessor cria | Tu revogas |
|---|---|---|---|
| Google Cloud (mind4time) | OAuth das apps; `com/scripts/search_google.py` (`GOOGLE_API_KEY`, `GOOGLE_SEARCH_CX`) | Nada: fica Owner dos projetos | O teu acesso de Owner |
| Microsoft Entra (tenant M4T) | Apps OAuth + Teams do kanban-op | Nada | **Apagar** as 2 apps do kanban-op (passa a pessoal) ou deixá-las para ele |
| OpenRouter | `AGENTE COM`, `com` (+ apps) | Chave dele | A tua |
| OpenAI | `MLM` (`OPENAI_API_KEY`) | Chave dele | A tua |
| Google AI | apps (ver handovers) | Chave dele | A tua |
| SerpAPI | `com` | Chave dele | A tua |
| Notion | `com` (`NOTION_API_KEY`), skill `crm-m4t` (Notion), `dados/m4t COM/apollo-notion-hr` | Integração dele, partilhada com as 4 BDs | A tua integração |
| Apollo | `dados/m4t COM/apollo-notion-hr` (`APOLLO_API_KEY`) | Chave dele | A tua |
| Asana (PAT) | apps, `asana-crm`, skill `crm-m4t` (Asana) | PAT dele | O teu PAT |
| Tally | ReportStudioEvolution | Chave nova da conta M4T | A tua |
| Resource Guru | Apps OAuth do kanban-op, registos-com-ai, opdashboard/RSE; conector claude.ai (`rg-bookings`) | As apps OAuth dele e o conector dele | As tuas apps e o teu conector |
| GitHub `MIND4TIME` | `fernanda`, `fernanda-ip`, `timeallocation` | — (a conta passa para ele) | `gh auth logout`, tokens |
| Google Drive partilhado M4T | "m4t Fernanda AI", pasta `handover GF` | Membro do Drive partilhado | Sais quando saíres da M4T |
| Claude (claude.ai) | Plugins `crm-m4t`, `brand-m4t`, `sprint-report-m4t`; artefactos do Radar | Carrega os plugins na conta dele | Nada a transferir; os artefactos ficam contigo |
| LinkedIn / Chrome | Skills `linkedin-*`, `radar-relacoes` | Usa a sessão dele | — |
| Chrome Web Store | `linkedin-conectar-ext` (não publicada) | Conta developer M4T, se publicar | — |
| cron-job.org | kanban-op (pessoal) | — | Fica contigo ou apagas |
| LaunchAgents deste Mac | `com.m4t.fernanda-converter`, `com.goncalofidalgo.radar-*` (3) | Reinstala no Mac dele | Desligar com `launchctl bootout` quando saíres |

## 5. O que falta

1. Confirmar no Drive (web) que a pasta `handover GF` acabou de subir e dar acesso ao sucessor.
2. **OK para push** dos commits por enviar em `MIND4TIME/fernanda` (2) e `fernanda-ip` (3).
3. **radar-relacoes e linkedin-\***: estão classificados M4T, mas o `radar-relacoes` diz
   "projeto pessoal" e lê o teu Gmail. Confirmar: entregar só o código (proposta) ou ficar contigo.
4. `cerebro-m4t`: decidir se juntas os 9 worktrees antes de entregar (ou se vão só como branches).
5. `dados/` (2,9 GB): vai inteiro, ou só o que não está já no Drive M4T.
6. Rodar as chaves da tabela acima depois da entrega (sucessor cria → troca → tu revogas).
