-- Estado singleton da app (ex.: cutoff da migração do histórico — ticket 05).
create table if not exists rse_meta (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

grant select, insert, update on rse_meta to anon, authenticated;

alter table rse_responses add column if not exists origem text; -- 'tally' | 'sheet_manual' | 'legacy'
