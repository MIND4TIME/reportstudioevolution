import { NextResponse } from "next/server";
import { db, lerFormadores } from "@/lib/db";
import { contractDB } from "@/lib/supabase";
import { mergeFormadorDatas, turmaKey } from "@/lib/curadoria";
import { paraSigla } from "@/lib/formadores";

// /curadoria/qualis — sugestão de "quem deu?" para TODAS as turmas de uma vez (coluna da tabela,
// para só validar). Fonte: formador do relatório (correção à mão ou contrato).
// Os nomes nas perguntas vêm no GET /api/curadoria/qualis.
// Chave da resposta: "SIGLA PROGRAMA TURMA" (o mesmo identificador que o QUALIS mostra).

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const partir = (v: string) => v.split(/\s*[,/&+;]\s*|\s+e\s+/i).map((s) => s.trim()).filter(Boolean);

interface Sug {
  relatorio?: { siglas: string[]; fonte: string };
}

export async function GET() {
  try {
    const turmas = (await db()`
      select sigla, programa, turma
      from rse_responses
      where section = 'evaluation' and sigla is not null and programa is not null and turma is not null
      group by 1, 2, 3
    `) as { sigla: string; programa: string; turma: string }[];
    const lista = await lerFormadores();
    const sigla = (v: string) => paraSigla(v, lista).toUpperCase();
    const siglas = (v: string) => [...new Set(partir(v).map(sigla))];
    const out: Record<string, Sug> = {};
    const chave = (t: { sigla: string; programa: string; turma: string }) => `${t.sigla} ${t.programa} ${t.turma}`.replace(/\s+/g, " ").trim();

    // 1. Formador do relatório (override vence o contrato)
    const siglasCli = [...new Set(turmas.map((t) => t.sigla))];
    const contrato = new Map<string, { formador: string | null; sessao_inicio: string | null; sessao_fim: string | null }>();
    if (siglasCli.length) {
      const { data, error } = await contractDB().from("turma_info").select("sigla, programa, turma, formador, sessao_inicio, sessao_fim").in("sigla", siglasCli);
      if (error) throw error;
      for (const r of data ?? []) contrato.set(turmaKey(r.sigla, r.programa, r.turma), r);
    }
    const overrides = (await db()`
      select sigla, programa, turma, formador, to_char(sessao_inicio,'YYYY-MM-DD') as sessao_inicio, to_char(sessao_fim,'YYYY-MM-DD') as sessao_fim
      from rse_turma_overrides`) as { sigla: string; programa: string; turma: string; formador: string | null; sessao_inicio: string | null; sessao_fim: string | null }[];
    const ovMap = new Map(overrides.map((o) => [turmaKey(o.sigla, o.programa, o.turma), o]));
    for (const t of turmas) {
      const m = mergeFormadorDatas(contrato.get(turmaKey(t.sigla, t.programa, t.turma)), ovMap.get(turmaKey(t.sigla, t.programa, t.turma)));
      if (m.formador) (out[chave(t)] ??= {}).relatorio = { siglas: siglas(m.formador), fonte: m.fonte };
    }

    return NextResponse.json({ sugestoes: out });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
