-- Perguntas equivalentes (ADR 0004): textos diferentes (PT/EN, variantes de forms) que são a mesma
-- métrica. Num relatório onde aparecem ≥2 textos da mesma métrica, as respostas juntam-se numa só
-- (média de todos os valores, n somado). Geral — vale para todos os programas, como os rótulos.

create table if not exists report_metricas (
  chave text primary key,                                    -- 'trainer', 'reasons', …
  tipo text not null check (tipo in ('numerica', 'aberta')), -- só informativo (UI)
  rotulo_pt text,                                            -- rótulo curto (gráfico / coluna)
  rotulo_en text,
  titulo_pt text,                                            -- texto completo (título da pergunta aberta, tooltip)
  titulo_en text,
  sort_order integer,
  updated_at timestamptz not null default now()
);

create table if not exists report_question_equivalences (
  id uuid primary key default gen_random_uuid(),
  question text not null unique,                             -- comparado normalizado (curadoriaKey)
  chave text not null references report_metricas (chave) on delete cascade on update cascade,
  idioma text not null check (idioma in ('pt', 'en')),
  created_at timestamptz not null default now()
);

-- Idioma do relatório por programa (null = automático: cabeçalhos em PT, como sempre foi).
alter table report_program_config add column if not exists idioma text check (idioma in ('pt', 'en'));
