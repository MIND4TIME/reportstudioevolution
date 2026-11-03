-- Arquivo ao nível da turma (null = todas as turmas dessa combinação cliente/programa/período).
-- Permite desarquivar uma turma de cada vez sem desarquivar o resto do período/programa.
alter table report_archived_scopes add column if not exists turma text;
