-- Lista de formadores escolhíveis (Definições → Formadores). O campo "Formador" do ecrã de
-- corrigir formador/datas passa a ser uma escolha desta lista em vez de texto livre.
-- Começa com os valores que já existem no contrato (turma_info usa iniciais).

create table if not exists report_formadores (
  nome text primary key,
  created_at timestamptz not null default now()
);

insert into report_formadores (nome)
values ('DS'), ('LS'), ('GF'), ('PP'), ('MT'), ('GM')
on conflict (nome) do nothing;
