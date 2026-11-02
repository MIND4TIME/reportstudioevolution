import { NextRequest, NextResponse } from "next/server";
import { contractDB } from "@/lib/supabase";
import { db } from "@/lib/db";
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
    const filtroTurma = turmas.length > 0;
    const raw = (await db()`
      select submission_id, respondent_id, turma, section, question, answer_value, answer_text
      from rse_responses
      where sigla = ${sigla} and programa = ${programa}
        and (${!filtroTurma} or turma = any(${turmas}))
      -- Ordem explícita: o relatório numera participantes e ordena perguntas pela ordem em que
      -- as linhas chegam. Antes dependia da ordem física da tabela (não garantida pelo Postgres).
      order by submitted_at nulls last, submission_id, question
    `) as Record<string, unknown>[];
    const rows: RespostaRow[] = raw.map((r) => ({
      submissionId: r.submission_id as string | null,
      respondentId: r.respondent_id as string | null,
      turma: r.turma as string | null,
      section: r.section as string | null,
      question: r.question as string,
      // numeric chega como string do driver — o resto do código espera number, como no PostgREST
      answerValue: r.answer_value == null ? null : Number(r.answer_value),
      answerText: r.answer_text as string | null,
    }));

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
        // Como no antigo: 1 gráfico por turma sempre; o Global só aparece com >1 turma (decide a UI).
        porTurma,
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
    const overridesData = (await db()`
      select sigla, programa, turma, formador, to_char(sessao_inicio, 'YYYY-MM-DD') as sessao_inicio,
             to_char(sessao_fim, 'YYYY-MM-DD') as sessao_fim
      from rse_turma_overrides
      where sigla = ${sigla} and programa = ${programa} and turma = any(${turmasNoScope})
    `) as { sigla: string; programa: string; turma: string; formador: string | null; sessao_inicio: string | null; sessao_fim: string | null }[];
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
