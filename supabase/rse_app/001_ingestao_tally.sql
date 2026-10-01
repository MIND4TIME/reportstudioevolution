-- Tabelas próprias da ingestão sem Sheets (ticket 08). Base própria do ReportStudio
-- (wljjwudodkcyibhrurqi), schema public — projeto isolado, não é a produção do m4t-op.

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
  question_id text,       -- chave estável do Tally (field.key), quando disponível
  question text,
  answer_value numeric,
  answer_text text,
  origem text,             -- 'tally' | 'sheet_manual' | 'legacy' — decisão 5 do ticket 05
  created_at timestamptz not null default now(),
  -- Ao contrário do public.survey_responses de produção, a chave inclui question_id quando
  -- existe — evita o bug conhecido (io-map §11) de duas perguntas com o mesmo texto ("00. Nome")
  -- colidirem e a segunda ser descartada em silêncio.
  unique (submission_id, question_id, question)
);

create index if not exists rse_responses_sigla_programa_turma_idx
  on rse_responses (sigla, programa, turma);

create index if not exists rse_responses_por_resolver_idx
  on rse_responses (submission_id)
  where sigla is null or programa is null or turma is null;
