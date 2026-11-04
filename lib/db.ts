import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

// Base própria no Neon (ADR 0002) — rse_responses, rse_forms, rse_meta, rse_turma_overrides.
// Só server-side (rotas API / scripts): DATABASE_URL tem a password do owner, nunca vai ao browser.
// Uso: `await db()\`select ... where sigla = ${sigla}\`` — devolve as linhas (array), parâmetros
// sempre escapados. Ao contrário do PostgREST, não há limite de 1000 linhas: não paginar.

let _sql: NeonQueryFunction<false, false> | null = null;

export function db(): NeonQueryFunction<false, false> {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL não definido. Ver .env.local.example.");
    _sql = neon(url);
  }
  return _sql;
}

export interface ResponseRow {
  tally_form_id: string;
  submission_id: string | null;
  respondent_id: string | null;
  submitted_at: string | null;
  client_raw: string | null;
  sigla: string | null;
  programa: string | null;
  turma: string | null;
  section: string | null;
  lang: string | null;
  question_id: string | null;
  question: string | null;
  answer_value: number | null;
  answer_text: string | null;
  origem?: "tally" | "sheet_manual" | "legacy" | null;
}

/** Upsert em massa de rse_responses (chave: submission_id, question_id, question) — uma ida ao
 * servidor por chamada. `origem` ausente não apaga a que já estiver gravada. */
export async function upsertResponses(rows: ResponseRow[]): Promise<void> {
  if (rows.length === 0) return;
  await db()`
    insert into rse_responses (tally_form_id, submission_id, respondent_id, submitted_at, client_raw, sigla,
      programa, turma, section, lang, question_id, question, answer_value, answer_text, origem)
    select tally_form_id, submission_id, respondent_id, submitted_at, client_raw, sigla,
      programa, turma, section, lang, question_id, question, answer_value, answer_text, origem
    from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as x(
      tally_form_id text, submission_id text, respondent_id text, submitted_at timestamptz, client_raw text,
      sigla text, programa text, turma text, section text, lang text, question_id text, question text,
      answer_value numeric, answer_text text, origem text)
    on conflict (submission_id, question_id, question) do update set
      tally_form_id = excluded.tally_form_id, respondent_id = excluded.respondent_id,
      submitted_at = excluded.submitted_at, client_raw = excluded.client_raw,
      -- Um identificador vazio vindo do Tally nunca apaga o que já estava preenchido.
      sigla = coalesce(excluded.sigla, rse_responses.sigla),
      programa = coalesce(excluded.programa, rse_responses.programa),
      turma = coalesce(excluded.turma, rse_responses.turma),
      section = excluded.section, lang = excluded.lang,
      answer_value = excluded.answer_value, answer_text = excluded.answer_text,
      origem = coalesce(excluded.origem, rse_responses.origem)
  `;
  await aplicarAtribuicoes();
}

/**
 * Reaplica as correções sobre o que veio do Tally: primeiro as regras confirmadas para ?client=
 * mal formado (rse_regras_client), depois as atribuições manuais por resposta (rse_atribuicoes),
 * que ganham sempre.
 */
export async function aplicarAtribuicoes(): Promise<number> {
  const porRegra = await db()`
    update rse_responses r set sigla = g.sigla, programa = g.programa, turma = g.turma
    from rse_regras_client g
    where trim(r.client_raw) = g.client_raw
      and (r.sigla is distinct from g.sigla or r.programa is distinct from g.programa or r.turma is distinct from g.turma)
      and not exists (select 1 from rse_atribuicoes a where a.chave = coalesce(r.submission_id, 'r:' || r.respondent_id))
    returning 1
  `;
  const rows = await db()`
    update rse_responses r set sigla = a.sigla, programa = a.programa, turma = a.turma
    from rse_atribuicoes a
    where a.chave = coalesce(r.submission_id, 'r:' || r.respondent_id)
      and (r.sigla is distinct from a.sigla or r.programa is distinct from a.programa or r.turma is distinct from a.turma)
    returning 1
  `;
  return porRegra.length + rows.length;
}

/** Formadores (sigla + nome completo) — Definições → Formadores. */
export async function lerFormadores(): Promise<{ sigla: string; nome: string | null }[]> {
  return (await db()`select sigla, nome from report_formadores order by lower(sigla)`) as { sigla: string; nome: string | null }[];
}
