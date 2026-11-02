-- Curadoria do relatório (ticket 04, decisão 2: as tabelas report_* mudam de casa para a base
-- própria). Mesmas colunas que public.report_* do m4t-op. Copiadas uma vez a 2 nov 2026 por
-- leitura única autorizada pelo Gonçalo (seed em db/seed/curadoria-2026-11-02.json); a partir daqui
-- vivem só aqui. A m4t-op continua a usar as suas — não há sincronização.

create table if not exists report_program_config (
  id uuid primary key default gen_random_uuid(),
  programa text not null unique,
  titulo text,
  subtitulo text,
  subtitle_en text,
  locked boolean not null default false,               -- true = só as perguntas abertas curadas
  skip_assessment_charts boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists report_question_labels (
  id uuid primary key default gen_random_uuid(),
  question text not null unique,
  label text,
  sort_order integer,
  updated_at timestamptz not null default now()
);

create table if not exists report_text_questions (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,          -- 'assessment' | 'evaluation'
  programa text,               -- null = vale para todos (evaluation)
  question text not null,
  created_at timestamptz not null default now(),
  unique (tipo, programa, question)
);

create table if not exists report_scope_overrides (
  id uuid primary key default gen_random_uuid(),
  cliente text not null,
  programa text,
  periodo text,
  skip_assessment_charts boolean,
  skip_evaluation_charts boolean,
  text_questions_assessment jsonb,
  text_questions_evaluation jsonb,
  created_at timestamptz not null default now()
);

create table if not exists report_archived_scopes (
  id uuid primary key default gen_random_uuid(),
  cliente text not null,
  programa text,
  periodo text,
  created_at timestamptz not null default now()
);
