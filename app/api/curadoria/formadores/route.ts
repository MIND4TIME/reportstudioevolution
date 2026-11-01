import { NextRequest, NextResponse } from "next/server";
import { contractDB } from "@/lib/supabase";
import { db } from "@/lib/db";
import { mergeFormadorDatas, turmaKey } from "@/lib/curadoria";

// Ticket 03: formador/datas derivados de turma_info (contrato de leitura), corrigíveis à mão.
// A correção fica em rse_turma_overrides (base própria) — nunca escreve no contrato.

export async function GET() {
  try {
    // Turmas distintas com respostas resolvidas (sigla/programa/turma preenchidos).
    const turmas = (await db()`
      select distinct sigla, programa, turma
      from rse_responses
      where sigla is not null and programa is not null and turma is not null
    `) as { sigla: string; programa: string; turma: string }[];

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

    const overridesData = (await db()`
      select sigla, programa, turma, formador, to_char(sessao_inicio, 'YYYY-MM-DD') as sessao_inicio,
             to_char(sessao_fim, 'YYYY-MM-DD') as sessao_fim
      from rse_turma_overrides
    `) as { sigla: string; programa: string; turma: string; formador: string | null; sessao_inicio: string | null; sessao_fim: string | null }[];
    const overrideBySigla = new Map(overridesData.map((o) => [turmaKey(o.sigla, o.programa, o.turma), o]));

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

    await db()`
      insert into rse_turma_overrides (sigla, programa, turma, formador, sessao_inicio, sessao_fim, updated_at)
      values (${sigla}, ${programa}, ${turma}, ${formador?.trim() || null}, ${sessaoInicio || null}, ${sessaoFim || null}, now())
      on conflict (sigla, programa, turma) do update set
        formador = excluded.formador, sessao_inicio = excluded.sessao_inicio,
        sessao_fim = excluded.sessao_fim, updated_at = excluded.updated_at
    `;

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
