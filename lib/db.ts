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
  origem?: "tally" | "tally_api" | "sheet_manual" | "legacy" | null;
}

export interface EspelhoForm {
  submissoesARetirar: string[];
  linhasARetirar: number;
  /** Retirado de facto (false em dry-run ou quando a proteção travou). */
  aplicado: boolean;
  bloqueado: string | null;
}

/**
 * Espelho 1:1 de um form do Tally: retira de rse_responses as linhas que o pull gravou
 * (origem 'tally_api', depois do corte) e que o Tally já não devolve — submissão apagada, ou
 * resposta que desapareceu numa edição. Cada linha retirada fica em rse_responses_removidas.
 *
 * Só chamar depois de ler o form inteiro do Tally sem erro: `presentes` tem de ser a lista
 * completa. Proteção: se for retirar mais do que max(5, 20%) das submissões que a base tem
 * deste form, não retira nada e devolve `bloqueado` (um Tally a devolver vazio por engano não
 * esvazia a base).
 */
export async function espelharForm(
  formId: string,
  cutoff: string | null,
  presentes: { submission_id: string; question_id: string | null; question: string | null }[],
  aplicar: boolean,
): Promise<EspelhoForm> {
  const p = JSON.stringify(presentes);
  const alvo = (await db()`
    with presentes as (
      select * from jsonb_to_recordset(${p}::jsonb) as x(submission_id text, question_id text, question text)
    )
    select r.submission_id,
           not exists (select 1 from presentes s where s.submission_id = r.submission_id) as submissao_apagada
    from rse_responses r
    where r.tally_form_id = ${formId} and r.origem = 'tally_api'
      and (${cutoff}::timestamptz is null or r.submitted_at > ${cutoff}::timestamptz)
      and not exists (
        select 1 from presentes s
        where s.submission_id = r.submission_id
          and s.question_id is not distinct from r.question_id and s.question is not distinct from r.question)
  `) as { submission_id: string; submissao_apagada: boolean }[];

  const submissoesARetirar = [...new Set(alvo.filter((a) => a.submissao_apagada).map((a) => a.submission_id))];
  const resultado: EspelhoForm = { submissoesARetirar, linhasARetirar: alvo.length, aplicado: false, bloqueado: null };
  if (alvo.length === 0) return resultado;

  const [{ n }] = (await db()`
    select count(distinct submission_id)::int as n from rse_responses
    where tally_form_id = ${formId} and origem = 'tally_api'
      and (${cutoff}::timestamptz is null or submitted_at > ${cutoff}::timestamptz)
  `) as { n: number }[];
  const limite = Math.max(5, Math.ceil(n * 0.2));
  if (submissoesARetirar.length > limite) {
    resultado.bloqueado = `ia retirar ${submissoesARetirar.length} de ${n} submissões (limite ${limite}) — não retirei nada; confirmar no Tally`;
    return resultado;
  }
  if (!aplicar) return resultado;

  await db()`
    with presentes as (
      select * from jsonb_to_recordset(${p}::jsonb) as x(submission_id text, question_id text, question text)
    ),
    alvo as (
      select r.* from rse_responses r
      where r.tally_form_id = ${formId} and r.origem = 'tally_api'
        and (${cutoff}::timestamptz is null or r.submitted_at > ${cutoff}::timestamptz)
        and not exists (
          select 1 from presentes s
          where s.submission_id = r.submission_id
            and s.question_id is not distinct from r.question_id and s.question is not distinct from r.question)
    ),
    arquivo as (
      insert into rse_responses_removidas (tally_form_id, submission_id, linha, motivo)
      select a.tally_form_id, a.submission_id, to_jsonb(a.*),
             case when exists (select 1 from presentes s where s.submission_id = a.submission_id)
                  then 'resposta_ja_nao_existe_no_tally' else 'submissao_apagada_no_tally' end
      from alvo a
      returning 1
    )
    delete from rse_responses r using alvo where r.id = alvo.id
  `;
  resultado.aplicado = true;
  return resultado;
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
