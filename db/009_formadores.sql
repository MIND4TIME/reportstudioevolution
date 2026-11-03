-- Formadores (Definições → Formadores). SIGLA = o que se guarda na turma e se vê na app;
-- NOME = nome completo que vai para o cliente (banner "Trainers" do relatório).
-- Começa com as siglas que já existem no contrato (turma_info usa iniciais).

create table if not exists report_formadores (
  sigla text primary key,
  nome text,
  created_at timestamptz not null default now()
);

-- 1.ª versão desta tabela tinha só "nome" (com as siglas lá dentro): passa a "sigla" + "nome".
do $$
begin
  if not exists (select 1 from information_schema.columns where table_name = 'report_formadores' and column_name = 'sigla') then
    alter table report_formadores rename column nome to sigla;
    alter table report_formadores add column nome text;
  end if;
end $$;

insert into report_formadores (sigla)
values ('DS'), ('LS'), ('GF'), ('PP'), ('MT'), ('GM')
on conflict (sigla) do nothing;

-- Nomes já conhecidos (aparecem nos próprios formulários do Tally). Os outros preenchem-se nas Definições.
update report_formadores set nome = 'Dulce Silva' where sigla = 'DS' and nome is null;
update report_formadores set nome = 'Gonçalo Fidalgo' where sigla = 'GF' and nome is null;
