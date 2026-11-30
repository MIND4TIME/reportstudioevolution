-- QUALIS (folha "Cursos Todos"): regras por turma, geridas na /curadoria/qualis.
-- Uma linha por turma tal como o QUALIS a vê (o identificador depois da curadoria das respostas).
-- Tudo opcional e combinável:
--   novo_ident  → as respostas desta turma contam para outra (corrigir identificador / juntar)
--   excluida    → a turma sai do QUALIS (o script apaga as linhas geradas dela na folha)
--   nps/formador→ valores fixos que substituem a média calculada
--   manual      → turma que não vem do Tally (só existe aqui); mes = AAAAMM do OP_ID
-- As respostas em rse_responses nunca são alteradas por estas regras.

create table if not exists qualis_turmas (
  ident text primary key,
  novo_ident text,
  excluida boolean not null default false,
  manual boolean not null default false,
  mes text check (mes is null or mes ~ '^[0-9]{6}$'),
  nps numeric check (nps is null or nps between 0 and 5),
  formador numeric check (formador is null or formador between 0 and 5),
  quem text,              -- iniciais dos formadores ("quem deu?"), ex. "DS, GF" → uma linha por formador
  nota text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
