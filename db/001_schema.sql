-- Base própria do ReportStudioEvolution no Neon (ADR 0002). Consolida supabase/rse_app/001-003
-- (que ficam como histórico). Postgres puro — sem roles anon/authenticated do Supabase: só o
-- servidor Next liga a esta base (DATABASE_URL), nunca o browser.

create table if not exists rse_forms (
  id uuid primary key default gen_random_uuid(),
  tally_form_id text not null unique,
  name text,
  workspace_id text,
  tipo text,     -- "assessment"/"evaluation" — curado, não vem do Tally. Null = por confirmar.
  lingua text,   -- "pt"/"en" — idem.
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists rse_responses (
  id uuid primary key default gen_random_uuid(),
  tally_form_id text not null references rse_forms(tally_form_id),
  submission_id text, -- nullable: ~710 linhas de produção não têm (ticket 02)
  respondent_id text,
  submitted_at timestamptz,
  client_raw text,
  sigla text,
  programa text,
  turma text,
  section text,
  lang text,
  question_id text,
  question text,
  answer_value numeric,
  answer_text text,
  origem text,             -- 'tally' | 'sheet_manual' | 'legacy' (ticket 05)
  created_at timestamptz not null default now(),
  unique (submission_id, question_id, question)
);

create index if not exists rse_responses_sigla_programa_turma_idx
  on rse_responses (sigla, programa, turma);

create index if not exists rse_responses_por_resolver_idx
  on rse_responses (submission_id)
  where sigla is null or programa is null or turma is null;

create table if not exists rse_meta (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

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
