import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { curadoriaKey } from "@/lib/report-curadoria";
import { lerConfigAvaliacao } from "@/lib/avaliacao-config";
import { eFormPadraoAvaliacao } from "@/lib/forms";

// Definições do relatório (tabelas report_*, base própria). Duas partes separadas:
//  • AVALIAÇÃO — geral, igual para todos os programas (regras guardadas com programa = null;
//    "só as perguntas escolhidas" em rse_meta.avaliacao).
//  • ASSESSMENT — por programa (título/subtítulo/locked/skip em report_program_config).
// GET ?secao=avaliacao        → perguntas de avaliação de todos os programas + regras gerais.
// GET ?programa=P365          → perguntas de assessment desse programa + configuração.
// GET ?secao=equivalencias   → métricas equivalentes (ADR 0004) + perguntas conhecidas para juntar.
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
      // Por pergunta E por formulário — a UI agrupa: formulários padrão (TR avaliação [PT]/[EN]),
      // exceções (outros forms/versões) e histórico importado (migração, Sheets).
      const linhas = (await db()`
        select r.question, r.tally_form_id as form_id, f.name as form, bool_or(r.answer_value is not null) as numerica,
               count(distinct coalesce(r.submission_id, r.respondent_id))::int as respostas, max(r.submitted_at) as ultima
        from rse_responses r join rse_forms f on f.tally_form_id = r.tally_form_id
        where lower(r.section) like '%evaluation%' and r.question is not null
        group by 1, 2, 3`) as { question: string; form_id: string; form: string; numerica: boolean; respostas: number; ultima: string | null }[];
      const porPergunta = new Map<string, PerguntaDados & { forms: { id: string; respostas: number }[] }>();
      const forms = new Map<string, { id: string; nome: string; grupo: "padrao" | "excecao" | "historico"; respostas: number; ultima: string | null }>();
      for (const l of linhas) {
        const p = porPergunta.get(l.question) ?? { question: l.question, numerica: false, respostas: 0, forms: [] };
        p.numerica ||= l.numerica;
        p.respostas += l.respostas;
        p.forms.push({ id: l.form_id, respostas: l.respostas });
        porPergunta.set(l.question, p);
        const historico = l.form_id === "migrado-05" || l.form_id.startsWith("sheet:");
        const f = forms.get(l.form_id) ?? { id: l.form_id, nome: l.form, grupo: historico ? "historico" : eFormPadraoAvaliacao(l.form) ? "padrao" : "excecao", respostas: 0, ultima: null };
        f.respostas = Math.max(f.respostas, l.respostas);
        const ultima = l.ultima ? new Date(l.ultima).toISOString() : null;
        if (ultima && (!f.ultima || ultima > f.ultima)) f.ultima = ultima;
        forms.set(l.form_id, f);
      }
      const perguntas = await montar([...porPergunta.values()], "evaluation", null);
      const formsPorPergunta = new Map([...porPergunta.values()].map((p) => [p.question, p.forms]));
      return NextResponse.json({
        config: await lerConfigAvaliacao(),
        perguntas: perguntas.map((p) => ({ ...p, forms: formsPorPergunta.get(p.question) ?? [] })),
        forms: [...forms.values()].sort((a, b) => (b.ultima ?? "").localeCompare(a.ultima ?? "")),
      });
    }
    if (sp.get("secao") === "equivalencias") {
      const [metricas, equivs, perguntas] = await Promise.all([
        db()`select chave, tipo, rotulo_pt, rotulo_en, titulo_pt, titulo_en, sort_order from report_metricas order by sort_order nulls last, chave`,
        db()`select question, chave, idioma from report_question_equivalences order by idioma desc, question`,
        db()`
          select question, min(lower(coalesce(section, ''))) like '%evaluation%' as avaliacao, bool_or(answer_value is not null) as numerica,
                 count(distinct coalesce(submission_id, respondent_id))::int as respostas, string_agg(distinct programa, ', ') as programas
          from rse_responses where question is not null and section is not null
          group by 1 order by 1`,
      ]);
      const porChave = new Map<string, { question: string; chave: string; idioma: string }[]>();
      for (const e of equivs as { question: string; chave: string; idioma: string }[]) porChave.set(e.chave, [...(porChave.get(e.chave) ?? []), e]);
      return NextResponse.json({
        metricas: (metricas as { chave: string }[]).map((m) => ({ ...m, membros: porChave.get(m.chave) ?? [] })),
        perguntas,
      });
    }
    if (!programa) {
      const rows = (await db()`
        select programa from rse_responses where programa is not null
        union select programa from report_program_config order by 1`) as { programa: string }[];
      return NextResponse.json({ programas: rows.map((r) => r.programa) });
    }
    const [config, perguntas] = await Promise.all([
      db()`select programa, titulo, subtitulo, subtitle_en, locked, skip_assessment_charts, idioma from report_program_config where programa = ${programa}`,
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
  | { acao: "config"; programa: string; titulo?: string; subtitulo?: string; subtitle_en?: string; idioma?: "pt" | "en" | null; locked?: boolean; skip_assessment_charts?: boolean }
  | { acao: "metrica-guardar"; chave: string; chaveAntiga?: string; tipo: "numerica" | "aberta"; rotulo_pt?: string; rotulo_en?: string; titulo_pt?: string; titulo_en?: string; ordem?: number | null }
  | { acao: "metrica-apagar"; chave: string }
  | { acao: "equiv-add"; chave: string; question: string; idioma: "pt" | "en" }
  | { acao: "equiv-del"; question: string }
  | { acao: "config-avaliacao"; soEscolhidas: boolean }
  | { acao: "texto"; programa: string | null; tipo: "assessment" | "evaluation"; question: string; mostrar: boolean }
  | { acao: "rotulo"; question: string; label: string | null; ordem: number | null }
  | { acao: "visivel"; programa: string | null; question: string; mostrar: boolean }
  | { acao: "formador-guardar"; sigla: string; nome: string | null }
  | { acao: "formador-del"; sigla: string };

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as Corpo | null;
  if (!b) return NextResponse.json({ error: "pedido inválido" }, { status: 400 });
  try {
    if (b.acao === "config") {
      await db()`
        insert into report_program_config (programa, titulo, subtitulo, subtitle_en, idioma, locked, skip_assessment_charts, updated_at)
        values (${b.programa}, ${b.titulo?.trim() || null}, ${b.subtitulo?.trim() || null}, ${b.subtitle_en?.trim() || null},
                ${b.idioma === "pt" || b.idioma === "en" ? b.idioma : null}, ${b.locked ?? false}, ${b.skip_assessment_charts ?? false}, now())
        on conflict (programa) do update set titulo = excluded.titulo, subtitulo = excluded.subtitulo, subtitle_en = excluded.subtitle_en,
          idioma = excluded.idioma, locked = excluded.locked, skip_assessment_charts = excluded.skip_assessment_charts, updated_at = now()`;
    } else if (b.acao === "metrica-guardar") {
      // Equivalências (ADR 0004): a métrica. Mudar a chave arrasta os textos (on update cascade).
      const chave = b.chave?.trim().toLowerCase().replace(/\s+/g, "_");
      if (!chave) return NextResponse.json({ error: "chave obrigatória" }, { status: 400 });
      const t = (v?: string) => v?.trim() || null;
      if (b.chaveAntiga && b.chaveAntiga !== chave) {
        await db()`update report_metricas set chave = ${chave}, tipo = ${b.tipo}, rotulo_pt = ${t(b.rotulo_pt)}, rotulo_en = ${t(b.rotulo_en)},
          titulo_pt = ${t(b.titulo_pt)}, titulo_en = ${t(b.titulo_en)}, sort_order = ${b.ordem ?? null}, updated_at = now() where chave = ${b.chaveAntiga}`;
      } else {
        await db()`
          insert into report_metricas (chave, tipo, rotulo_pt, rotulo_en, titulo_pt, titulo_en, sort_order)
          values (${chave}, ${b.tipo}, ${t(b.rotulo_pt)}, ${t(b.rotulo_en)}, ${t(b.titulo_pt)}, ${t(b.titulo_en)}, ${b.ordem ?? null})
          on conflict (chave) do update set tipo = excluded.tipo, rotulo_pt = excluded.rotulo_pt, rotulo_en = excluded.rotulo_en,
            titulo_pt = excluded.titulo_pt, titulo_en = excluded.titulo_en, sort_order = excluded.sort_order, updated_at = now()`;
      }
    } else if (b.acao === "metrica-apagar") {
      await db()`delete from report_metricas where chave = ${b.chave}`; // os textos saem com ela (cascade)
    } else if (b.acao === "equiv-add" || b.acao === "equiv-del") {
      // Um texto pertence a uma só métrica: comparação normalizada, como os rótulos.
      const existentes = (await db()`select id, question from report_question_equivalences`) as { id: string; question: string }[];
      for (const e of existentes.filter((x) => curadoriaKey(x.question) === curadoriaKey(b.question)))
        await db()`delete from report_question_equivalences where id = ${e.id}`;
      if (b.acao === "equiv-add") {
        if (b.idioma !== "pt" && b.idioma !== "en") return NextResponse.json({ error: "idioma pt ou en" }, { status: 400 });
        await db()`insert into report_question_equivalences (question, chave, idioma) values (${b.question}, ${b.chave}, ${b.idioma})`;
      }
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
    } else if (b.acao === "formador-guardar" || b.acao === "formador-del") {
      // Lista de formadores. Remover da lista não mexe nas turmas que já têm essa sigla.
      const sigla = b.sigla?.trim().toUpperCase();
      if (!sigla) return NextResponse.json({ error: "sigla obrigatória" }, { status: 400 });
      if (b.acao === "formador-guardar") {
        const nome = b.nome?.trim() || null;
        await db()`insert into report_formadores (sigla, nome) values (${sigla}, ${nome}) on conflict (sigla) do update set nome = excluded.nome`;
      } else await db()`delete from report_formadores where sigla = ${sigla}`;
    } else {
      return NextResponse.json({ error: "ação desconhecida" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
