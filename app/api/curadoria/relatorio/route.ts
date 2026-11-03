import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { curadoriaKey } from "@/lib/report-curadoria";

// Editor da curadoria do relatório (tabelas report_*, base própria) — por programa:
// título/subtítulo/locked/skip, perguntas abertas que aparecem, rótulos curtos + ordem.
// GET  ?programa=P365 → tudo o que é preciso para o ecrã (inclui as perguntas vistas nos dados).
// GET  (sem programa)  → lista de programas (dos dados + da configuração).
// POST { acao, ... }   → ver em baixo.

export async function GET(req: NextRequest) {
  const programa = req.nextUrl.searchParams.get("programa");
  try {
    if (!programa) {
      const rows = (await db()`
        select programa from rse_responses where programa is not null
        union select programa from report_program_config order by 1`) as { programa: string }[];
      return NextResponse.json({ programas: rows.map((r) => r.programa) });
    }
    const [config, curadas, rotulos, perguntas, ocultas] = await Promise.all([
      db()`select programa, titulo, subtitulo, subtitle_en, locked, skip_assessment_charts from report_program_config where programa = ${programa}`,
      db()`select tipo, programa, question from report_text_questions where programa = ${programa} or programa is null`,
      db()`select question, label, sort_order from report_question_labels`,
      // Perguntas que aparecem nos dados deste programa, por secção e tipo de resposta.
      db()`
        select case when lower(section) like '%evaluation%' then 'evaluation' else 'assessment' end as tipo, question,
               bool_or(answer_value is not null) as numerica, count(distinct coalesce(submission_id, respondent_id))::int as respostas
        from rse_responses where programa = ${programa} and question is not null
        group by 1, 2 order by 1, 2`,
      db()`select question from report_hidden_questions where programa = ${programa}`,
    ]);
    const ocultasKeys = new Set((ocultas as { question: string }[]).map((o) => curadoriaKey(o.question)));
    const curadasKeys = new Map((curadas as { tipo: string; programa: string | null; question: string }[]).map((c) => [`${c.tipo}|${curadoriaKey(c.question)}`, c]));
    const rotulosMap = new Map((rotulos as { question: string; label: string | null; sort_order: number | null }[]).map((r) => [curadoriaKey(r.question), r]));
    const lista = (perguntas as { tipo: string; question: string; numerica: boolean; respostas: number }[]).map((p) => {
      const cur = curadasKeys.get(`${p.tipo}|${curadoriaKey(p.question)}`);
      const rot = rotulosMap.get(curadoriaKey(p.question));
      return {
        ...p,
        curada: Boolean(cur),
        curadaGeral: cur?.programa === null,
        rotulo: rot?.label ?? null,
        ordem: rot?.sort_order ?? null,
        oculta: ocultasKeys.has(curadoriaKey(p.question)),
      };
    });
    return NextResponse.json({ config: config[0] ?? null, perguntas: lista });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

type Corpo =
  | { acao: "config"; programa: string; titulo?: string; subtitulo?: string; locked?: boolean; skip_assessment_charts?: boolean }
  | { acao: "texto"; programa: string; tipo: "assessment" | "evaluation"; question: string; mostrar: boolean }
  | { acao: "rotulo"; question: string; label: string | null; ordem: number | null }
  | { acao: "visivel"; programa: string; question: string; mostrar: boolean };

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as Corpo | null;
  if (!b) return NextResponse.json({ error: "pedido inválido" }, { status: 400 });
  try {
    if (b.acao === "config") {
      await db()`
        insert into report_program_config (programa, titulo, subtitulo, locked, skip_assessment_charts, updated_at)
        values (${b.programa}, ${b.titulo?.trim() || null}, ${b.subtitulo?.trim() || null}, ${b.locked ?? false}, ${b.skip_assessment_charts ?? false}, now())
        on conflict (programa) do update set titulo = excluded.titulo, subtitulo = excluded.subtitulo,
          locked = excluded.locked, skip_assessment_charts = excluded.skip_assessment_charts, updated_at = now()`;
    } else if (b.acao === "texto") {
      if (b.mostrar) {
        // Grava por programa (explícito). As curadas "gerais" (programa null, evaluation) continuam a valer.
        await db()`insert into report_text_questions (tipo, programa, question) values (${b.tipo}, ${b.programa}, ${b.question})
                   on conflict (tipo, programa, question) do nothing`;
      } else {
        const todas = (await db()`select id, question, programa from report_text_questions
                                  where tipo = ${b.tipo} and (programa = ${b.programa} or programa is null)`) as { id: string; question: string; programa: string | null }[];
        const alvo = todas.filter((t) => curadoriaKey(t.question) === curadoriaKey(b.question) && t.programa === b.programa);
        for (const t of alvo) await db()`delete from report_text_questions where id = ${t.id}`;
        if (alvo.length === 0 && todas.some((t) => curadoriaKey(t.question) === curadoriaKey(b.question))) {
          return NextResponse.json({ error: "Esta pergunta está curada para todos os programas (geral) — não se esconde só aqui." }, { status: 409 });
        }
      }
    } else if (b.acao === "rotulo") {
      const existentes = (await db()`select id, question from report_question_labels`) as { id: string; question: string }[];
      const alvo = existentes.find((e) => curadoriaKey(e.question) === curadoriaKey(b.question));
      if (alvo) await db()`update report_question_labels set label = ${b.label?.trim() || null}, sort_order = ${b.ordem}, updated_at = now() where id = ${alvo.id}`;
      else await db()`insert into report_question_labels (question, label, sort_order) values (${b.question}, ${b.label?.trim() || null}, ${b.ordem})`;
    } else if (b.acao === "visivel") {
      if (b.mostrar) {
        const todas = (await db()`select id, question from report_hidden_questions where programa = ${b.programa}`) as { id: string; question: string }[];
        for (const t of todas.filter((t) => curadoriaKey(t.question) === curadoriaKey(b.question))) {
          await db()`delete from report_hidden_questions where id = ${t.id}`;
        }
      } else {
        await db()`insert into report_hidden_questions (programa, question) values (${b.programa}, ${b.question})
                   on conflict (programa, question) do nothing`;
      }
    } else {
      return NextResponse.json({ error: "ação desconhecida" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
