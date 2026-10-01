import { NextRequest, NextResponse } from "next/server";
import { supabase, contractDB } from "@/lib/supabase";
import {
  computeAverages,
  countSubmissions,
  groupByTurma,
  buildParticipantTable,
  mediaDasMedias,
  collectTextAnswers,
  type RespostaRow,
} from "@/lib/report";
import { mergeFormadorDatas, turmaKey } from "@/lib/curadoria";

// Payload já agregado (médias, não a tabela crua) — decisão do 04: preferir agregação no
// servidor. sigla+programa obrigatórios; turma opcional (repete várias vezes na query para
// filtrar mais que uma). Sem turma = todas as turmas desse sigla+programa.

function isSection(value: string | null, name: "assessment" | "evaluation"): boolean {
  return (value ?? "").toLowerCase().includes(name);
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const sigla = searchParams.get("sigla");
  const programa = searchParams.get("programa");
  const turmas = searchParams.getAll("turma");
  if (!sigla || !programa) return NextResponse.json({ error: "sigla e programa são obrigatórios" }, { status: 400 });

  try {
    const PAGE_SIZE = 1000;
    const rows: RespostaRow[] = [];
    let from = 0;
    for (;;) {
      let query = supabase
        .from("rse_responses")
        .select("submission_id, respondent_id, turma, section, question, answer_value, answer_text")
        .eq("sigla", sigla)
        .eq("programa", programa)
        .range(from, from + PAGE_SIZE - 1);
      if (turmas.length > 0) query = query.in("turma", turmas);
      const { data, error } = await query;
      if (error) throw error;
      if (!data || data.length === 0) break;
      rows.push(
        ...data.map((r) => ({
          submissionId: r.submission_id,
          respondentId: r.respondent_id,
          turma: r.turma,
          section: r.section,
          question: r.question,
          answerValue: r.answer_value,
          answerText: r.answer_text,
        })),
      );
      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    const turmasNoScope = [...new Set(rows.map((r) => r.turma).filter((t): t is string => Boolean(t)))].sort();

    function buildSection(name: "assessment" | "evaluation") {
      const secRows = rows.filter((r) => isSection(r.section, name));
      const porTurma = [...groupByTurma(secRows)].map(([turma, tRows]) => ({
        turma,
        averages: computeAverages(tRows),
        responseCount: countSubmissions(tRows),
      }));
      return {
        global: { averages: computeAverages(secRows), responseCount: countSubmissions(secRows) },
        porTurma: secRows.length > 0 && turmasNoScope.length > 1 ? porTurma : [],
        perguntasAbertas: collectTextAnswers(secRows),
      };
    }

    const evaluationRows = rows.filter((r) => isSection(r.section, "evaluation"));
    const participantesPorTurma = [...groupByTurma(evaluationRows)].map(([turma, tRows]) => {
      const participantes = buildParticipantTable(tRows);
      return { turma, participantes, mediaTurma: mediaDasMedias(participantes) };
    });

    // Formador/datas por turma (ticket 03) — derivado do contrato, override humano por cima.
    const contratoBySigla = new Map<string, { formador: string | null; sessao_inicio: string | null; sessao_fim: string | null }>();
    if (turmasNoScope.length > 0) {
      const { data } = await contractDB()
        .from("turma_info")
        .select("sigla, programa, turma, formador, sessao_inicio, sessao_fim")
        .eq("sigla", sigla)
        .eq("programa", programa)
        .in("turma", turmasNoScope);
      for (const r of data ?? []) {
        contratoBySigla.set(turmaKey(r.sigla, r.programa, r.turma), { formador: r.formador, sessao_inicio: r.sessao_inicio, sessao_fim: r.sessao_fim });
      }
    }
    const { data: overridesData } = await supabase
      .from("rse_turma_overrides")
      .select("sigla, programa, turma, formador, sessao_inicio, sessao_fim")
      .eq("sigla", sigla)
      .eq("programa", programa)
      .in("turma", turmasNoScope.length > 0 ? turmasNoScope : [""]);
    const overrideBySigla = new Map((overridesData ?? []).map((o) => [turmaKey(o.sigla, o.programa, o.turma), o]));
    const turmasInfo = turmasNoScope.map((turma) => {
      const key = turmaKey(sigla, programa, turma);
      return { turma, ...mergeFormadorDatas(contratoBySigla.get(key), overrideBySigla.get(key)) };
    });

    return NextResponse.json({
      sigla,
      programa,
      turmas: turmasNoScope,
      turmasInfo,
      responseCountGlobal: countSubmissions(rows),
      assessment: buildSection("assessment"),
      evaluation: buildSection("evaluation"),
      participantesPorTurma,
    });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
