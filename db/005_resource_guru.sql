-- Tokens OAuth do Resource Guru do ReportStudio (app OAuth própria — NÃO os da m4t-op, que
-- rodam o refresh_token a cada uso e partiam se fossem partilhados). Uma linha só (id = 1).
create table if not exists rg_tokens (
  id int primary key default 1 check (id = 1),
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
