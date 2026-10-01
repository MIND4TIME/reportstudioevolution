import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { periodoFrom } from "@/lib/report";

// Âmbito disponível para o seletor: sigla → programa → turma → período. Só linhas resolvidas
// (sigla/programa/turma preenchidos) — as "por resolver" ficam de fora até o 03 as tratar.

const PAGE_SIZE = 1000;

export async function GET() {
  try {
    const seen = new Set<string>();
    const scope: { sigla: string; programa: string; turma: string; periodo: string | null }[] = [];

    // Sem paginar, o Supabase só devolve as primeiras 1000 linhas — com 29k+ linhas isso
    // esconde clientes inteiros do seletor consoante a ordem (arbitrária) de retorno.
    let from = 0;
    for (;;) {
      const { data, error } = await supabase
        .from("rse_responses")
        .select("sigla, programa, turma, submitted_at")
        .not("sigla", "is", null)
        .not("programa", "is", null)
        .not("turma", "is", null)
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;

      for (const r of data) {
        const key = `${r.sigla}${r.programa}${r.turma}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const periodo = periodoFrom(r.turma, r.submitted_at);
        scope.push({ sigla: r.sigla as string, programa: r.programa as string, turma: r.turma as string, periodo: periodo?.label ?? null });
      }

      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    scope.sort((a, b) => a.sigla.localeCompare(b.sigla) || a.programa.localeCompare(b.programa) || a.turma.localeCompare(b.turma));
    return NextResponse.json(scope);
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
