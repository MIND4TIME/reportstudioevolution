import { NextRequest, NextResponse } from "next/server";
import { contractDB } from "@/lib/supabase";
import { db, upsertResponses, type ResponseRow } from "@/lib/db";
import { parseIdentifier } from "@/lib/parse-identifier";

// Migração do histórico (ticket 05) — operação ÚNICA, não um cron. Lê tudo o que já está
// acessível via o contrato de leitura (rse_contract.survey_responses, produção real) e copia
// para a base própria, com `origem` calculado por comparação entre o que o client_raw daria
// hoje (parseIdentifier) e o que já está gravado — se bater, foi automático ("tally"); se não
// bater ou faltar, alguém corrigiu à mão na Sheet ("sheet_manual"). `legacy-%` no respondent_id
// marca as linhas antigas sem período (decisão 4 do 05).
//
// Dry-run por omissão (mesma convenção do m4t-op): só grava com ?commit=1.
// Ao gravar, fixa o cutoff em rse_meta — é a fronteira que o 08 usa (submitted_at > cutoff)
// para nunca duplicar contra este histórico.
//
// NÃO cobre o backfill das ~5 483 linhas que só existem na Sheet e nunca chegaram ao Supabase
// (decisão 1 do 05) — isso precisa dos dados que o Gonçalo depositar, é um passo à parte.

const PAGE_SIZE = 1000;

function norm(a: string | null): string | null {
  return a ? a.trim().toUpperCase() : null;
}

/**
 * "sheet_manual" só quando a linha está RESOLVIDA (sigla+programa+turma todos presentes) mas
 * não bate com o que o client_raw daria hoje — só aí houve mesmo intervenção humana a proteger.
 * Uma linha ainda por resolver (algum campo null) não é "manual", é só pendente — fica "tally"
 * por omissão, sem nada para proteger de uma re-importação.
 */
function computeOrigem(
  respondentId: string | null,
  clientRaw: string | null,
  storedSigla: string | null,
  storedPrograma: string | null,
  storedTurma: string | null,
): "tally" | "sheet_manual" | "legacy" {
  if (respondentId?.startsWith("legacy-")) return "legacy";

  const resolvida = Boolean(storedSigla && storedPrograma && storedTurma);
  if (!resolvida) return "tally";

  const parsed = parseIdentifier(clientRaw);
  const bate =
    norm(parsed.sigla) === norm(storedSigla) &&
    norm(parsed.programa) === norm(storedPrograma) &&
    norm(parsed.turma) === norm(storedTurma);
  return bate ? "tally" : "sheet_manual";
}

export async function GET(req: NextRequest) {
  // Migração já feita (cutoff fixado a 14 set 2026). Em produção fica desligada — correr de novo
  // com ?commit=1 reescreveria rse_meta.historico_cutoff. Só em local, de propósito.
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Desligado em produção — correr só em local." }, { status: 410 });
  }
  const commit = req.nextUrl.searchParams.get("commit") === "1";
  const counts = { tally: 0, sheet_manual: 0, legacy: 0 };
  let totalRows = 0;
  let maxSubmittedAt: string | null = null;
  const errors: string[] = [];

  try {
    let from = 0;
    for (;;) {
      const { data, error } = await contractDB()
        .from("survey_responses")
        .select("respondent_id, submission_id, submitted_at, client_raw, sigla, programa, turma, section, lang, question, answer_value, answer_text")
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;

      const rows: ResponseRow[] = data.map((r) => {
        const origem = computeOrigem(r.respondent_id, r.client_raw, r.sigla, r.programa, r.turma);
        counts[origem] += 1;
        if (r.submitted_at && (!maxSubmittedAt || r.submitted_at > maxSubmittedAt)) maxSubmittedAt = r.submitted_at;
        return {
          tally_form_id: "migrado-05", // não veio da ingestão do 08 — placeholder claro, não confundir com um form real
          submission_id: r.submission_id,
          respondent_id: r.respondent_id,
          submitted_at: r.submitted_at,
          client_raw: r.client_raw,
          sigla: r.sigla,
          programa: r.programa,
          turma: r.turma,
          section: r.section,
          lang: r.lang,
          question_id: r.question, // sem id real do Tally aqui — texto da pergunta faz de chave estável
          question: r.question,
          answer_value: r.answer_value,
          answer_text: r.answer_text,
          origem,
        };
      });

      totalRows += rows.length;

      if (commit) {
        if (!(await ensureMigradoForm())) throw new Error("Falha a criar rse_forms placeholder 'migrado-05'");
        try {
          await upsertResponses(rows);
        } catch (upsertError) {
          errors.push(`page ${from}: ${(upsertError as Error).message}`);
        }
      }

      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    if (commit && maxSubmittedAt) {
      const value = { submitted_at: maxSubmittedAt, migrated_at: new Date().toISOString(), rows: totalRows };
      await db()`
        insert into rse_meta (key, value) values ('historico_cutoff', ${JSON.stringify(value)}::jsonb)
        on conflict (key) do update set value = excluded.value, updated_at = now()
      `;
    }

    return NextResponse.json({ commit, totalRows, counts, cutoff: maxSubmittedAt, errors });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message, totalRows, counts }, { status: 500 });
  }
}

let migradoFormEnsured = false;
async function ensureMigradoForm(): Promise<boolean> {
  if (migradoFormEnsured) return true;
  try {
    await db()`
      insert into rse_forms (tally_form_id, name) values ('migrado-05', 'Migração do histórico (ticket 05)')
      on conflict (tally_form_id) do update set name = excluded.name
    `;
  } catch {
    return false;
  }
  migradoFormEnsured = true;
  return true;
}
