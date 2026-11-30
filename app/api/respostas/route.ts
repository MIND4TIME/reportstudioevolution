import { NextRequest, NextResponse } from "next/server";
import { contractDB } from "@/lib/supabase";

// Lê respostas de survey através do contrato de leitura (rse_contract.survey_responses),
// nunca de public.survey_responses diretamente. Filtros por sigla/programa/turma, como o
// relatório atual faz; limit obrigatório para não repetir o "despejar tudo" de hoje (ticket 04).

const SELECT_COLS =
  "respondent_id, submission_id, submitted_at, sigla, programa, turma, client_raw, section, lang, question, answer_value, answer_text";

function mapRow(row: Record<string, unknown>) {
  return {
    respondentId: row.respondent_id,
    submissionId: row.submission_id,
    submittedAt: row.submitted_at,
    sigla: row.sigla,
    programa: row.programa,
    turma: row.turma,
    clientRaw: row.client_raw,
    section: row.section,
    lang: row.lang,
    question: row.question,
    answerValue: row.answer_value,
    answerText: row.answer_text,
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const sigla = searchParams.get("sigla");
  const programa = searchParams.get("programa");
  const turma = searchParams.get("turma");
  const limit = Math.min(Number(searchParams.get("limit") ?? 50), 500);

  try {
    let query = contractDB().from("survey_responses").select(SELECT_COLS).limit(limit);
    if (sigla) query = query.eq("sigla", sigla);
    if (programa) query = query.eq("programa", programa);
    if (turma) query = query.eq("turma", turma);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json((data ?? []).map(mapRow));
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
