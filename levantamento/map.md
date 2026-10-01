# Mapa — Pipeline ReportStudio (surveys → relatórios)

Tracker: markdown local (`ReportStudioEvolution/levantamento/`). Tickets em `issues/`.

> **Esforço concluído.** O levantamento está feito (ver Decisions so far) e as decisões que ele
> expôs passaram para o mapa [ReportStudio com input 100% automático](../map.md),
> que é onde o trabalho continua. Os tickets `03` a `07` foram transferidos para lá.

## Destination

Um **mapa de I/O completo e verificado** do componente ReportStudio — a fatia da `m4t-op`
que vai das submissões do Tally até ao relatório PDF/PPTX do cliente — incluindo o que
está fora do repositório (Tally, Google Sheets, Supabase em produção, Apps Script legado).

Chegámos ao fim quando: para cada entrada e cada saída se sabe **quem escreve, quem lê,
com que frequência e o que acontece se falhar**; e quando as ambiguidades que o mapa
expuser estiverem decididas (fonte de verdade, fronteira do componente, contrato do
identifier) — não implementadas, decididas. A implementação é outro esforço.

## Notes

- Domínio: `m4t-op` (`github.com/MIND4TIME/opdashboard`), Next.js + Supabase + Vercel;
  `m4t-op-hub/` (docs + migrations); `ReportStudio/` (site estático legado, congelado).
- Skills a consultar por sessão: `grilling` e `domain-modeling` (default), `research` para
  tickets AFK.
- PT-PT nas notas; termos técnicos e código em inglês.
- **Nada de inventar estado vivo.** Se um facto depende do Supabase/Tally/Sheets e não se
  consegue verificar, vai para *Not yet specified* ou para um ticket — nunca para uma
  afirmação no mapa.
- Isto é planeamento. Nenhum ticket altera código da `m4t-op`.
- **Contexto que não se vê no repo, já estabelecido:** o pipeline legado (Tally → Sheet `Pivoted`
  → Apps Script 06:20 UTC → `data.json` → GitHub Pages) continua vivo em paralelo com a `m4t-op`;
  e as Google Sheets contêm atribuição cliente/programa/turma feita à mão que o Tally não tem.
  Ver [[reportstudio-pipeline]] e [[repor-antes-de-migrar]].

## Decisions so far

- [01 — Superfície de I/O no código](issues/01-io-surface-codigo.md): levantada e escrita em
  [assets/io-map.md](assets/io-map.md) — 8 sistemas externos, 13 tabelas, 4 caminhos de escrita
  em `survey_*`, 2 crons, 1 webhook que já não grava respostas. Cinco pontos cegos e seis
  tensões identificadas (incluindo duas filosofias opostas sobre a fonte de verdade e
  migrations fora de sincronia com o código).
- [02 — Superfície viva do Tally](issues/02-superficie-viva-tally.md): 37 forms em 5 workspaces,
  2 274 submissões, o núcleo são 8 forms (79% do volume) — levantamento em
  [assets/tally-inventory.md](assets/tally-inventory.md). Todos os forms verificados têm o hidden
  field `client` preenchido, em 4 tokens. Encontrados **dois identifiers corrompidos** (um com o
  carácter de controlo U+0016, outro com espaço a mais) e um form com **labels de pergunta
  duplicados** que a chave de `survey_responses` rejeita em silêncio. Webhooks e sheets ligadas
  **não são observáveis** pelo MCP do Tally.

### Frontier

Vazia — os tickets abertos foram transferidos para o
[mapa novo](../map.md): `03` → Cobertura real do input hoje, `04` → Como o repo
novo lê sem tocar na produção, `05` → O que resta a correr do legado, `06` → Garantir o identifier
na origem. O `07` foi respondido pela Q4 (repositório próprio).

## Not yet specified

- **Reconstruir ou manter a UI do relatório.** `report.html` (1799 linhas de HTML+JS de uma
  peça, ECharts/pdfMake/PptxGenJS por CDN) é o que o cliente final vê. Só faz sentido decidir
  depois de saber o que o `03` e o `05` revelarem sobre quanta manutenção ela ainda leva.
- **O que fazer ao `ReportStudio/` no disco** (23 MB de `data.json`, cópia divergente da UI).
  Depende do `05`.
- **Observabilidade das syncs.** O `sync-sheets` conta linhas ignoradas e identifiers em branco
  mas ninguém lê os contadores; o webhook já esteve 5 dias sem entregar sem ninguém dar por isso.
  Ainda não é uma pergunta afiada — falta saber, do `04`, qual o caminho que fica.
- **Reposição da base a partir das migrations.** Sabendo que há drift (`row_hash`,
  `last_synced_at`), falta perceber a extensão antes de formular a pergunta.

## Out of scope

- Construir seja o que for. Este mapa era levantamento e decisão; a construção vive no
  [mapa novo](../map.md).
