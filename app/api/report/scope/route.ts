import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { periodoFrom } from "@/lib/report";

// Âmbito disponível para o seletor: sigla → programa → turma → período. Só linhas resolvidas
// (sigla/programa/turma preenchidos) — as "por resolver" ficam de fora até o 03 as tratar.
// O período vem da turma ("T1 mai.26") ou, sem isso, da primeira submissão (periodoFrom).
// Tira o que está arquivado (report_archived_scopes).

interface Arquivado {
  cliente: string;
  programa: string | null;
  periodo: string | null;
  turma: string | null;
}

export async function GET() {
  try {
    const [rawRows, rawArquivados] = await Promise.all([
      db()`
        select sigla, programa, turma, min(submitted_at) as submitted_at
        from rse_responses
        where sigla is not null and programa is not null and turma is not null
        group by sigla, programa, turma
      `,
      db()`select cliente, programa, periodo, turma from report_archived_scopes`,
    ]);
    const rows = rawRows as { sigla: string; programa: string; turma: string; submitted_at: Date | string | null }[];
    const arquivados = rawArquivados as Arquivado[];

    const arquivado = (sigla: string, programa: string, periodo: string | null, turma: string) =>
      arquivados.some(
        (a) =>
          a.cliente === sigla && (a.programa === null || a.programa === programa) && (a.periodo === null || a.periodo === periodo) && (a.turma === null || a.turma === turma),
      );

    const scope = rows
      .map((r) => {
        const submittedAt = r.submitted_at instanceof Date ? r.submitted_at.toISOString() : r.submitted_at;
        const periodo = periodoFrom(r.turma, submittedAt);
        return { sigla: r.sigla, programa: r.programa, turma: r.turma, periodo: periodo?.label ?? null, periodoKey: periodo?.sortKey ?? 0 };
      })
      .filter((s) => !arquivado(s.sigla, s.programa, s.periodo, s.turma));

    // Sem nome da empresa: rse_contract.crm_empresas tem a sigla vazia (verificado a 2 nov 2026),
    // não há como ligar sigla → nome. Fica só a sigla, como no antigo.
    const out = scope;
    out.sort((a, b) => a.sigla.localeCompare(b.sigla) || a.programa.localeCompare(b.programa) || a.turma.localeCompare(b.turma));
    return NextResponse.json(out);
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
