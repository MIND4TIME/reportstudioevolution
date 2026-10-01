import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { contractDB } from "@/lib/supabase";
import { mergeFormadorDatas, turmaKey } from "@/lib/curadoria";

// Ticket 03: formador/datas derivados de turma_info (contrato de leitura), corrigíveis à mão.
// A correção fica em rse_turma_overrides (base própria) — nunca escreve no contrato.

const PAGE_SIZE = 1000;

export async function GET() {
  try {
    // Turmas distintas com respostas resolvidas (sigla/programa/turma preenchidos).
    const seen = new Set<string>();
    const turmas: { sigla: string; programa: string; turma: string }[] = [];
    let from = 0;
    for (;;) {
      const { data, error } = await supabase
        .from("rse_responses")
        .select("sigla, programa, turma")
        .not("sigla", "is", null)
        .not("programa", "is", null)
        .not("turma", "is", null)
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      for (const r of data) {
        const key = turmaKey(r.sigla as string, r.programa as string, r.turma as string);
        if (seen.has(key)) continue;
        seen.add(key);
        turmas.push({ sigla: r.sigla as string, programa: r.programa as string, turma: r.turma as string });
      }
      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    // Derivado do contrato — turma_info é pequena (uma linha por turma), sem paginar à parte.
    const contratoBySigla = new Map<string, { formador: string | null; sessao_inicio: string | null; sessao_fim: string | null }>();
    const siglas = [...new Set(turmas.map((t) => t.sigla))];
    if (siglas.length > 0) {
      const { data, error } = await contractDB()
        .from("turma_info")
        .select("sigla, programa, turma, formador, sessao_inicio, sessao_fim")
        .in("sigla", siglas);
      if (error) throw error;
      for (const r of data ?? []) {
        contratoBySigla.set(turmaKey(r.sigla, r.programa, r.turma), {
          formador: r.formador,
          sessao_inicio: r.sessao_inicio,
          sessao_fim: r.sessao_fim,
        });
      }
    }

    const { data: overridesData, error: overridesError } = await supabase
      .from("rse_turma_overrides")
      .select("sigla, programa, turma, formador, sessao_inicio, sessao_fim");
    if (overridesError) throw overridesError;
    const overrideBySigla = new Map((overridesData ?? []).map((o) => [turmaKey(o.sigla, o.programa, o.turma), o]));

    const resultado = turmas
      .map((t) => {
        const key = turmaKey(t.sigla, t.programa, t.turma);
        const merged = mergeFormadorDatas(contratoBySigla.get(key), overrideBySigla.get(key));
        return { ...t, ...merged };
      })
      .sort((a, b) => a.sigla.localeCompare(b.sigla) || a.programa.localeCompare(b.programa) || a.turma.localeCompare(b.turma));

    return NextResponse.json(resultado);
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { sigla, programa, turma, formador, sessaoInicio, sessaoFim } = body as {
      sigla?: string;
      programa?: string;
      turma?: string;
      formador?: string | null;
      sessaoInicio?: string | null;
      sessaoFim?: string | null;
    };
    if (!sigla || !programa || !turma) {
      return NextResponse.json({ error: "sigla, programa e turma são obrigatórios" }, { status: 400 });
    }

    const { error } = await supabase.from("rse_turma_overrides").upsert(
      {
        sigla,
        programa,
        turma,
        formador: formador?.trim() || null,
        sessao_inicio: sessaoInicio || null,
        sessao_fim: sessaoFim || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "sigla,programa,turma" },
    );
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
