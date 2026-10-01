# 04 — Como o repo novo lê sem tocar na produção

Type: grilling
Status: resolved

## Question

A Q4 decidiu repositório próprio e a restrição dura diz que a produção atual não pode ser afetada.
As duas coisas juntas levantam a questão de onde é que o sistema novo vai buscar os dados.

Opções na mesa:

- **Ler o Supabase de produção** (`myvnjnvnthzxshxidnwu`) com credenciais **só de leitura**. Zero
  escrita, mas continua acoplado ao esquema da `m4t-op` e a qualquer migração que ela faça.
- **Base própria, alimentada direto do Tally** pela API REST. Independente, mas duplica ingestão —
  e, enquanto o `01` não estiver feito, herda os mesmos identifiers partidos sem a rede de
  segurança da Sheet.
- **Clone/réplica do Supabase de produção**, sincronizado periodicamente. Isolado, mas com atraso
  e mais uma peça para manter.

Decidir também:

1. Onde vivem as tabelas `report_*` (curadoria: títulos, rótulos, perguntas abertas, arquivo) —
   ficam na `m4t-op`, mudam de casa, ou passam a ser duplicadas?
2. Se o sistema novo escreve alguma coisa, **onde** escreve, já que não pode escrever na produção.
3. Que acontece se a `m4t-op` mudar o esquema a meio — quem fica responsável por não partir o novo.
4. Se há alguma leitura que, por volume, chegue a incomodar a produção (o `reports/data` puxa
   `survey_responses` inteiro para o browser hoje).

## Answer

**Correção de facto primeiro**: a opção "ler a Supabase de produção" listada acima nomeava
`myvnjnvnthzxshxidnwu`. O ticket `02`, resolvido em paralelo, mostrou que esse projeto está
INACTIVE ("FLOWISE") e que a produção real da `m4t-op` é `iisvudxjyuciuytlfiva` (dashboard
mal rotulado "M4T-DEV"; serve `qualisdashboard.vercel.app` ao vivo). Toda a decisão abaixo
refere-se a `iisvudxjyuciuytlfiva`.

Grilling com o utilizador, 15 set 2026:

1. **Fonte de dados — ler a produção real, read-only, via contrato de views/RPC.** Rejeitadas:
   base própria alimentada do Tally (duplica ingestão e ainda assim precisa de ler
   `crm_empresas`/`consultants`/`turma_info` de algum lado) e réplica periódica (mais uma peça a
   manter; o próprio código já desconfia de cópias — `sync-formadores` lê o Tally ao vivo por o
   webhook ter ficado dias sem entregar). O repo novo nunca lê tabelas cruas, só a view/RPC que
   serve de contrato — a `m4t-op` pode mudar por baixo sem partir o novo, desde que a view se
   mantenha.
2. **Tabelas `report_*` (curadoria) mudam de casa** para a base própria do repo novo. A `m4t-op`
   deixa de as ter; sem duplicação. Responde também a "se o sistema novo escreve alguma coisa,
   onde": escreve na sua própria base, nestas tabelas.
3. **Deriva de esquema — disciplina, não enforcement automático.** Quem migra a `m4t-op` e toca
   tabelas cobertas pela view atualiza a view no mesmo commit. Um health-check que alerte sobre
   quebras de contrato fica para o item de Observabilidade do mapa (fog, ainda em aberto).
4. **Volume de leitura — nunca mais do que o equivalente de hoje.** O `reports/data` já carrega
   `survey_responses` inteiro (28 448 linhas) contra a mesma `iisvud`; o repo novo herda essa
   carga, não a agrava. Preferir agregação no servidor (a view devolve médias, não a tabela crua)
   em vez de despejar tudo para o browser como hoje.

Modelo de domínio fixado em [`CONTEXT.md`](../CONTEXT.md) (termos: Resposta, Curadoria, Contrato
de leitura, Produção real) e [`docs/adr/0001-leitura-via-contrato-de-views.md`](../docs/adr/0001-leitura-via-contrato-de-views.md).
