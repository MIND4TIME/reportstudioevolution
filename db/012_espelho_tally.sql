-- Espelho 1:1 com o Tally (23 nov 2026). O pull passa a retirar o que deixou de existir no Tally
-- (submissão apagada, resposta removida numa edição, pergunta renomeada). Nada se perde: a linha
-- inteira fica aqui em jsonb antes de sair de rse_responses — repor é um insert a partir de `linha`.
create table if not exists rse_responses_removidas (
  id uuid primary key default gen_random_uuid(),
  tally_form_id text,
  submission_id text,
  linha jsonb not null,
  motivo text not null,  -- 'submissao_apagada_no_tally' | 'resposta_ja_nao_existe_no_tally'
  removida_em timestamptz not null default now()
);

create index if not exists rse_responses_removidas_submission_idx on rse_responses_removidas (submission_id);

-- As linhas gravadas pelo pull ficam marcadas — só essas o espelho pode retirar. Antes ficavam
-- com origem null (forms reais do Tally, depois do corte do histórico).
update rse_responses set origem = 'tally_api'
where origem is null
  and tally_form_id not like 'sheet:%' and tally_form_id <> 'migrado-05'
  and submitted_at > (select (value->>'submitted_at')::timestamptz from rse_meta where key = 'historico_cutoff');
