import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { curadoriaKey } from "@/lib/report-curadoria";
import { lerConfigAvaliacao } from "@/lib/avaliacao-config";

// Definições do relatório (tabelas report_*, base própria). Duas partes separadas:
//  • AVALIAÇÃO — geral, igual para todos os programas (regras guardadas com programa = null;
//    "só as perguntas escolhidas" em rse_meta.avaliacao).
//  • ASSESSMENT — por programa (título/subtítulo/locked/skip em report_program_config).
// GET ?secao=avaliacao        → perguntas de avaliação de todos os programas + regras gerais.
// GET ?programa=P365          → perguntas de assessment desse programa + configuração.
// GET (sem nada)              → lista de programas.
// POST { acao, ... }          → ver tipo Corpo.

interface PerguntaDados {
  question: string;
  numerica: boolean;
  respostas: number;
}

async function montar(perguntas: PerguntaDados[], tipo: "assessment" | "evaluation", programa: string | null) {
  const [curadas, rotulos, ocultas] = await Promise.all([
    programa === null
      ? db()`select question from report_text_questions where tipo = ${tipo} and programa is null`
      : db()`select question from report_text_questions where tipo = ${tipo} and programa = ${programa}`,
    db()`select question, label, sort_order from report_question_labels`,
    programa === null
      ? db()`select question from report_hidden_questions where programa is null`
      : db()`select question from report_hidden_questions where programa = ${programa}`,
  ]);
  const curadasKeys = new Set((curadas as { question: string }[]).map((c) => curadoriaKey(c.question)));
  const ocultasKeys = new Set((ocultas as { question: string }[]).map((o) => curadoriaKey(o.question)));
  const rotulosMap = new Map((rotulos as { question: string; label: string | null; sort_order: number | null }[]).map((r) => [curadoriaKey(r.question), r]));
  return perguntas.map((p) => {
    const k = curadoriaKey(p.question);
    const rot = rotulosMap.get(k);
    return { ...p, tipo, curada: curadasKeys.has(k), oculta: ocultasKeys.has(k), rotulo: rot?.label ?? null, ordem: rot?.sort_order ?? null };
  });
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const programa = sp.get("programa");
  try {
    if (sp.get("secao") === "avaliacao") {
      const perguntas = (await db()`
        select question, bool_or(answer_value is not null) as numerica, count(distinct coalesce(submission_id, respondent_id))::int as respostas
        from rse_responses where lower(section) like '%evaluation%' and question is not null
        group by 1 order by 1`) as PerguntaDados[];
      return NextResponse.json({ config: await lerConfigAvaliacao(), perguntas: await montar(perguntas, "evaluation", null) });
    }
    if (!programa) {
      const rows = (await db()`
        select programa from rse_responses where programa is not null
        union select programa from report_program_config order by 1`) as { programa: string }[];
      return NextResponse.json({ programas: rows.map((r) => r.programa) });
    }
    const [config, perguntas] = await Promise.all([
      db()`select programa, titulo, subtitulo, subtitle_en, locked, skip_assessment_charts from report_program_config where programa = ${programa}`,
      db()`
        select question, bool_or(answer_value is not null) as numerica, count(distinct coalesce(submission_id, respondent_id))::int as respostas
        from rse_responses where programa = ${programa} and lower(coalesce(section, '')) not like '%evaluation%' and question is not null
        group by 1 order by 1`,
    ]);
    return NextResponse.json({ config: config[0] ?? null, perguntas: await montar(perguntas as PerguntaDados[], "assessment", programa) });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** programa = null → regra geral da Avaliação. */
type Corpo =
  | { acao: "config"; programa: string; titulo?: string; subtitulo?: string; locked?: boolean; skip_assessment_charts?: boolean }
  | { acao: "config-avaliacao"; soEscolhidas: boolean }
  | { acao: "texto"; programa: string | null; tipo: "assessment" | "evaluation"; question: string; mostrar: boolean }
  | { acao: "rotulo"; question: string; label: string | null; ordem: number | null }
  | { acao: "visivel"; programa: string | null; question: string; mostrar: boolean };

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
    } else if (b.acao === "config-avaliacao") {
      await db()`
        insert into rse_meta (key, value, updated_at) values ('avaliacao', ${JSON.stringify({ soEscolhidas: b.soEscolhidas })}::jsonb, now())
        on conflict (key) do update set value = excluded.value, updated_at = now()`;
    } else if (b.acao === "texto") {
      const programa = b.tipo === "evaluation" ? null : b.programa; // avaliação é sempre geral
      const existentes = (
        programa === null
          ? await db()`select id, question from report_text_questions where tipo = ${b.tipo} and programa is null`
          : await db()`select id, question from report_text_questions where tipo = ${b.tipo} and programa = ${programa}`
      ) as { id: string; question: string }[];
      const iguais = existentes.filter((t) => curadoriaKey(t.question) === curadoriaKey(b.question));
      if (b.mostrar && iguais.length === 0) await db()`insert into report_text_questions (tipo, programa, question) values (${b.tipo}, ${programa}, ${b.question})`;
      if (!b.mostrar) for (const t of iguais) await db()`delete from report_text_questions where id = ${t.id}`;
    } else if (b.acao === "visivel") {
      const existentes = (
        b.programa === null
          ? await db()`select id, question from report_hidden_questions where programa is null`
          : await db()`select id, question from report_hidden_questions where programa = ${b.programa}`
      ) as { id: string; question: string }[];
      const iguais = existentes.filter((t) => curadoriaKey(t.question) === curadoriaKey(b.question));
      if (b.mostrar) for (const t of iguais) await db()`delete from report_hidden_questions where id = ${t.id}`;
      else if (iguais.length === 0) await db()`insert into report_hidden_questions (programa, question) values (${b.programa}, ${b.question})`;
    } else if (b.acao === "rotulo") {
      const existentes = (await db()`select id, question from report_question_labels`) as { id: string; question: string }[];
      const alvo = existentes.find((e) => curadoriaKey(e.question) === curadoriaKey(b.question));
      if (alvo) await db()`update report_question_labels set label = ${b.label?.trim() || null}, sort_order = ${b.ordem}, updated_at = now() where id = ${alvo.id}`;
      else await db()`insert into report_question_labels (question, label, sort_order) values (${b.question}, ${b.label?.trim() || null}, ${b.ordem})`;
    } else {
      return NextResponse.json({ error: "ação desconhecida" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
