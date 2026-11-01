import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { periodoFrom } from "@/lib/report";

// Âmbito disponível para o seletor: sigla → programa → turma → período. Só linhas resolvidas
// (sigla/programa/turma preenchidos) — as "por resolver" ficam de fora até o 03 as tratar.
// O período vem da primeira submissão da turma (mesma regra do periodoFrom).

export async function GET() {
  try {
    const rows = (await db()`
      select sigla, programa, turma, min(submitted_at) as submitted_at
      from rse_responses
      where sigla is not null and programa is not null and turma is not null
      group by sigla, programa, turma
    `) as { sigla: string; programa: string; turma: string; submitted_at: Date | string | null }[];

    const scope = rows.map((r) => {
      const submittedAt = r.submitted_at instanceof Date ? r.submitted_at.toISOString() : r.submitted_at;
      const periodo = periodoFrom(r.turma, submittedAt);
      return { sigla: r.sigla, programa: r.programa, turma: r.turma, periodo: periodo?.label ?? null };
    });

    scope.sort((a, b) => a.sigla.localeCompare(b.sigla) || a.programa.localeCompare(b.programa) || a.turma.localeCompare(b.turma));
    return NextResponse.json(scope);
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
