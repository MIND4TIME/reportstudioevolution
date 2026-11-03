-- Definições: perguntas numéricas que NÃO entram nos gráficos de um programa (por defeito entram
-- todas). Num relatório concreto podem voltar a ser mostradas, como exceção (edição do relatório).
create table if not exists report_hidden_questions (
  id uuid primary key default gen_random_uuid(),
  programa text not null,
  question text not null,
  created_at timestamptz not null default now(),
  unique (programa, question)
);
