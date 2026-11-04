-- Regras para ?client= mal formado (ex.: "aegonsantanderT2", sem espaços). O sistema PROPÕE a
-- tradução para "SIGLA PROGRAMA TURMA"; só passa a regra quando o Gonçalo a confirma no ecrã de
-- curadoria. Confirmada, aplica-se sozinha a todas as respostas com esse ?client= — as que já
-- existem e as que a ingestão trouxer depois. Atribuições manuais por resposta (rse_atribuicoes)
-- continuam a ganhar sobre a regra.

create table if not exists rse_regras_client (
  client_raw text primary key,   -- o ?client= tal como vem do Tally (trim), comparação exata
  sigla text not null,
  programa text not null,
  turma text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
