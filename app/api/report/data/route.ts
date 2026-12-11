import { NextRequest, NextResponse } from "next/server";
import { contractDB } from "@/lib/supabase";
import { db, lerFormadores } from "@/lib/db";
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
import { lerConfigAvaliacao } from "@/lib/avaliacao-config";
import {
  buildLabelMap,
  curadoriaKey,
  ordenarPorCuradoria,
  textQuestionKeys,
  type ProgramConfig,
  type QuestionLabel,
  type TextQuestion,
} from "@/lib/report-curadoria";
import { aplicarEquivalencias, type Equivalencia, type Idioma, type Metrica } from "@/lib/equivalencias";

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
      select submission_id, respondent_id, submitted_at, turma, section, question, answer_value, answer_text, tally_form_id
      from rse_responses
      where sigla = ${sigla} and programa = ${programa}
        and (${!filtroTurma} or turma = any(${turmas}))
      -- Ordem explícita: o relatório numera participantes e ordena perguntas pela ordem em que
      -- as linhas chegam. Antes dependia da ordem física da tabela (não garantida pelo Postgres).
      order by submitted_at nulls last, submission_id, question
    `) as Record<string, unknown>[];
    const rowsOriginais: RespostaRow[] = raw.map((r) => ({
      submissionId: r.submission_id as string | null,
      respondentId: r.respondent_id as string | null,
      submittedAt: r.submitted_at == null ? null : String(r.submitted_at),
      turma: r.turma as string | null,
      section: r.section as string | null,
      question: r.question as string,
      // numeric chega como string do driver — o resto do código espera number, como no PostgREST
      answerValue: r.answer_value == null ? null : Number(r.answer_value),
      answerText: r.answer_text as string | null,
    }));

    // Perguntas equivalentes (ADR 0004): textos da mesma métrica (PT/EN, variantes) juntam-se numa
    // só pergunta "≡chave" quando o relatório tem ≥2 deles. Tudo o que vem a seguir já vê as juntas.
    const [metricaRows, equivRows] = await Promise.all([
      db()`select chave, tipo, rotulo_pt, rotulo_en, titulo_pt, titulo_en, sort_order from report_metricas`,
      db()`select question, chave, idioma from report_question_equivalences`,
    ]);
    const eq = aplicarEquivalencias(rowsOriginais, metricaRows as Metrica[], equivRows as Equivalencia[]);
    const rows = eq.rows;

    // Perguntas deste relatório agrupadas por secção e formulário — para o botão "Perguntas" do
    // relatório (escolher o que aparece). A migração e as Sheets juntam-se como "Histórico".
    const nomesForms = new Map(
      ((await db()`select tally_form_id, name from rse_forms`) as { tally_form_id: string; name: string }[]).map((f) => [f.tally_form_id, f.name]),
    );
    const formularios = new Map<string, { sec: "assessment" | "evaluation"; form: string; perguntas: Map<string, boolean> }>();
    for (const r of raw) {
      const sec = isSection(r.section as string | null, "evaluation") ? "evaluation" : isSection(r.section as string | null, "assessment") ? "assessment" : null;
      if (!sec || !r.question) continue;
      const fid = r.tally_form_id as string;
      const form = fid === "migrado-05" || fid.startsWith("sheet:") ? "Histórico (antes de set.26)" : (nomesForms.get(fid) ?? fid);
      const k = `${sec}|${form}`;
      const g = formularios.get(k) ?? { sec, form, perguntas: new Map<string, boolean>() };
      const q = eq.mapear(r.question as string);
      g.perguntas.set(q, (g.perguntas.get(q) ?? false) || r.answer_value != null);
      formularios.set(k, g);
    }

    const turmasNoScope = [...new Set(rows.map((r) => r.turma).filter((t): t is string => Boolean(t)))].sort();

    // Definições (report_*, base própria). AVALIAÇÃO = regras gerais (programa null, rse_meta.avaliacao);
    // ASSESSMENT = regras do programa (report_program_config, programa = X).
    const [configRows, labelRows, textRows, hiddenRows, configAvaliacao] = await Promise.all([
      db()`select programa, titulo, subtitulo, subtitle_en, locked, skip_assessment_charts, idioma from report_program_config where programa = ${programa}`,
      db()`select question, label, sort_order from report_question_labels`,
      db()`select tipo, programa, question from report_text_questions where programa = ${programa} or programa is null`,
      db()`select programa, question from report_hidden_questions where programa = ${programa} or programa is null`,
      lerConfigAvaliacao(),
    ]);
    // Perguntas numéricas escondidas dos gráficos — vêm marcadas (oculta), a UI tira-as por defeito
    // e deixa repô-las num relatório concreto, como exceção.
    const ocultasDe = (geral: boolean) =>
      new Set((hiddenRows as { programa: string | null; question: string }[]).filter((h) => (h.programa === null) === geral).map((h) => curadoriaKey(h.question)));
    const ocultasPorSecao = { assessment: ocultasDe(false), evaluation: ocultasDe(true) };
    const config = (configRows as ProgramConfig[])[0] ?? null;
    const labels = buildLabelMap(labelRows as QuestionLabel[]);
    const labelsEq = eq.labelMap(labels);
    const locked = config?.locked ?? false;
    const avg = (rs: RespostaRow[], sec: "assessment" | "evaluation") =>
      // Juntada: só fica escondida se todos os textos por trás dela estiverem escondidos.
      ordenarPorCuradoria(computeAverages(rs), (a) => a.question, labelsEq).map((a) =>
        eq.membrosDe(a.question).every((m) => ocultasPorSecao[sec].has(curadoriaKey(m))) ? { ...a, oculta: true } : a,
      );

    function buildSection(name: "assessment" | "evaluation") {
      const secRows = rows.filter((r) => isSection(r.section, name));
      const porTurma = [...groupByTurma(secRows)].map(([turma, tRows]) => ({
        turma,
        averages: avg(tRows, name),
        responseCount: countSubmissions(tRows),
      }));
      // Só as perguntas abertas escolhidas: assessment segue o "locked" do programa; avaliação a regra geral.
      const soEscolhidas = name === "evaluation" ? configAvaliacao.soEscolhidas : locked;
      const todas = collectTextAnswers(secRows);
      const curadas = textQuestionKeys(textRows as TextQuestion[], name, programa!);
      const perguntasAbertas = soEscolhidas ? todas.filter((p) => eq.membrosDe(p.question).some((m) => curadas.has(curadoriaKey(m)))) : todas;
      return {
        global: { averages: avg(secRows, name), responseCount: countSubmissions(secRows) },
        // Como no antigo: 1 gráfico por turma sempre; o Global só aparece com >1 turma (decide a UI).
        porTurma,
        perguntasAbertas,
        // Fora da curadoria, com as respostas — o relatório pode acrescentá-las como exceção.
        perguntasAbertasOcultas: todas.filter((p) => !perguntasAbertas.includes(p)),
      };
    }

    // Rótulos curtos e textos completos: automático (idioma null — o de sempre; juntadas no idioma
    // da maioria das respostas) e por idioma escolhido (PT/EN no relatório ou no programa).
    type Textos = { rotulos: Record<string, string>; titulos: Record<string, string> };
    const textosEm = (idioma: Idioma | null): Textos => {
      const t: Textos = { rotulos: {}, titulos: {} };
      for (const q of new Set(rows.map((r) => r.question))) {
        const l = eq.rotulo(q, idioma, labels);
        if (l) t.rotulos[q] = l;
        const ti = eq.titulo(q, idioma);
        if (ti) t.titulos[q] = ti;
      }
      return t;
    };
    const auto = textosEm(null);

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
      formadores: await lerFormadores(),
      responseCountGlobal: countSubmissions(rows),
      assessment: buildSection("assessment"),
      evaluation: buildSection("evaluation"),
      participantesPorTurma,
      formularios: [...formularios.values()].map((g) => ({
        sec: g.sec,
        form: g.form,
        perguntas: [...g.perguntas.entries()].map(([question, numerica]) => ({ question, numerica })),
      })),
      curadoria: {
        titulo: config?.titulo?.trim() || null,
        subtitulo: config?.subtitulo?.trim() || null,
        locked,
        skipAssessmentCharts: config?.skip_assessment_charts ?? false,
        subtituloEn: config?.subtitle_en?.trim() || null,
        /** Idioma por defeito do programa (null = automático: cabeçalhos PT). */
        idioma: config?.idioma ?? null,
        rotulos: auto.rotulos,
        titulos: auto.titulos,
        porIdioma: { pt: textosEm("pt"), en: textosEm("en") },
      },
    });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
