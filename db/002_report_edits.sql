-- Edições do relatório, versionadas (ADR 0002). Append-only: cada "Guardar" é uma linha nova,
-- nunca se sobrescreve. O relatório abre na mais recente; "Ver original" = sem edições
-- (regenerado dos dados, não se guarda). Não se guardam ficheiros exportados.

create table if not exists report_edits (
  id uuid primary key default gen_random_uuid(),
  scope_key text not null,   -- sigla|programa|turmas ordenadas por vírgula ('' = todas)
  sigla text not null,
  programa text not null,
  turmas text[] not null default '{}',
  edits jsonb not null,      -- { textos, apagadas, resumos, charts, rotulos } — ver lib/report-edits.ts
  autor text,                -- sem utilizadores por agora (uso interno); fica para quando houver login
  created_at timestamptz not null default now()
);

create index if not exists report_edits_scope_idx on report_edits (scope_key, created_at desc);
