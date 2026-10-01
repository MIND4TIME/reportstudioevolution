---
status: accepted
---

# Ler a produção real via contrato de views/RPC, não duplicar nem replicar

O repo novo precisa de dados que só existem na Supabase de produção da `m4t-op`
(`iisvudxjyuciuytlfiva`) — respostas de survey e tabelas de referência como `crm_empresas`,
`consultants`, `turma_info` — mas a restrição dura do esforço proíbe qualquer mudança que afete
essa produção. Foram consideradas três formas de obter esses dados: ler a produção diretamente
com credenciais só de leitura, construir uma base própria alimentada diretamente pelo Tally, ou
manter uma réplica/clone sincronizado periodicamente.

Decidimos **ler a produção real através de uma camada fina de views/RPC** (o "contrato de
leitura"), em vez de tabelas cruas. Alimentar uma base própria diretamente do Tally duplicaria a
ingestão e mesmo assim precisaria de ler as tabelas de referência de algum lado; uma réplica
periódica isola da carga de produção mas introduz atraso e uma peça nova a manter — e o próprio
código da `m4t-op` já mostra desconfiança de cópias desatualizadas (`sync-formadores` lê o Tally
ao vivo em vez de confiar numa cópia, depois de o webhook ter ficado dias sem entregar). A leitura
direta com credenciais só de leitura dá uma garantia ao nível do Postgres (não "best effort") sem
duplicar nada, ao custo de acoplamento ao esquema da `m4t-op` — mitigado pelo contrato: só a view
muda por trás, não o repo novo.

As tabelas `report_*` de curadoria não fazem parte deste contrato — mudam de casa para a base
própria do repo novo (decisão separada, mesmo ticket).

Deriva de esquema gere-se por disciplina, não por enforcement automático: quem migra a `m4t-op`
e toca tabelas cobertas pela view atualiza a view no mesmo commit. Um health-check automático que
alerte sobre quebras de contrato fica para o item de Observabilidade do mapa, ainda em aberto.

Detalhe: [ticket 04 do mapa ReportStudioEvolution](../../issues/04-ler-sem-tocar-na-producao.md).
