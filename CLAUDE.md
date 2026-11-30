# CLAUDE.md

**Começar por [SESSION_INDEX.md](SESSION_INDEX.md)** — mapa denso, estado atual da construção.
**Credenciais, IDs, componentes, rotas, tabelas → [INVENTARIO.md](INVENTARIO.md)** (ler só a secção precisa; nunca tem valores secretos).

## Convenções
Este projeto segue `~/.claude/m4t-starter/M4T_STACK_CONVENTIONS.md` (stack, design, backend, componentes).
Templates partilhados já em `lib/` (`supabase`, `target-progress`, `brand`, `dates`) e
`components/Modal.tsx`. Usar, não reinventar. Nunca inventar cores (usar `lib/brand.ts`)
nem reimplementar modais (usar `<Modal>`). Datas sempre via `lib/dates.ts` (Europe/Lisbon).
UI/comentários em PT, código em EN.

## Planeamento deste esforço

Antes de construir qualquer coisa que não esteja óbvia neste ficheiro, ler **[map.md](map.md)** —
é o mapa wayfinder que decidiu toda a arquitetura (destino, decisões, restrições). Termos de
domínio (Resposta, Curadoria, Contrato de leitura, Produção real) em [CONTEXT.md](CONTEXT.md).
As justificações arquiteturais mais profundas estão em `docs/adr/`. Os tickets individuais em
`issues/*.md` têm o detalhe completo de cada decisão, incluindo os números levantados.

**Restrição dura, herdada do mapa: nada aqui pode afetar a produção do ReportStudio atual**
(`m4t-op`/`opdashboard`, Tally → Sheets → Apps Script/`sync-sheets`). Este repo só lê, nunca
escreve na produção.

## Específico deste projeto

- **Domínio:** ReportStudio novo — gera os relatórios de assessment/evaluation que hoje o
  `m4t-op` produz (mesmo conteúdo, secções e cálculos), mas com o input obtido sem nenhuma
  intervenção manual: nem respostas, nem metadados de scope (formador, datas).
- **Leitura da produção real:** `iisvudxjyuciuytlfiva` no Supabase (não `myvnjnvnthzxshxidnwu` —
  ver `CONTEXT.md` § Produção real). Nunca tabelas cruas — só através do contrato de leitura
  (views/RPC), ainda por implementar (`docs/adr/0001-leitura-via-contrato-de-views.md`).
- **Curadoria (`report_*`):** dona deste repo, não da `m4t-op` — tabelas próprias na base deste
  projeto (título/rótulos/perguntas abertas/arquivo), não duplicadas.
- **Ingestão nova:** pull agendado (cron diário) à API REST do Tally, nunca webhook nem Google
  Sheets. Traz todos os forms sem filtro de workspace. Fica **pronto mas desligado** até a
  migração do histórico (ticket `05`) fechar a deduplicação — filtro por `submitted_at` acima da
  data de corte da migração.
- **Formador/datas:** derivados de `turma_info` (Resource Guru); nunca escondem uma turma —
  ficam "por confirmar" se faltarem. Seletor mostra e deixa corrigir (override humano registado).
- **Correção pontual (clientes que o Tally não identifica):** ecrã de curadoria neste repo, fila
  única "por resolver" partilhada com identifier e formador/datas — não três mecanismos.
- **Regras próprias:** sem utilizadores/multi-tenant — uso interno M4T. Equivalência de output
  medida contra o scope de referência ESTEVE—P365—mai.26 (ticket `07`), conteúdo/estrutura, não
  pixel a pixel.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
