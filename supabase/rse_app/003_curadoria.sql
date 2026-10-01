-- Ecrã de curadoria / correção pontual (ticket 03 + fila "por resolver" do 01/08 — um só
-- mecanismo de pendências, decisão 4 do ticket 03). Duas frentes:
--
-- 1. Identificador por resolver: corrige-se diretamente em rse_responses (sigla/programa/turma
--    nulos) — é a base própria deste repo, não a produção, por isso escrever aqui é seguro.
-- 2. Formador/datas: NUNCA se escreve em turma_info (é produção real, só de leitura pelo
--    contrato — ver 04/CONTEXT.md). A correção humana fica numa tabela própria, aplicada por
--    cima do que o contrato deriva, sem contaminar a próxima sync do sync-formadores.

create table if not exists rse_turma_overrides (
  id uuid primary key default gen_random_uuid(),
  sigla text not null,
  programa text not null,
  turma text not null,
  formador text,
  sessao_inicio date,
  sessao_fim date,
  updated_at timestamptz not null default now(),
  unique (sigla, programa, turma)
);

grant select, insert, update on rse_turma_overrides to anon, authenticated;
