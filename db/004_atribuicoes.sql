-- Atribuição manual de respostas sem identificador (?client= vazio ou ilegível no Tally).
-- É o registo durável de "esta resposta pertence a X": a ingestão volta a puxar as submissões do
-- Tally com o client vazio, e sem isto a correção perdia-se. Depois de cada ingestão, as
-- atribuições são reaplicadas a rse_responses (ganham sempre). Uma linha por resposta.

create table if not exists rse_atribuicoes (
  chave text primary key,        -- submission_id, ou 'r:'||respondent_id quando não há submission_id
  sigla text not null,
  programa text not null,
  turma text not null,
  client_raw text,               -- o que vinha do Tally (vazio/ilegível), para memória
  origem text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
