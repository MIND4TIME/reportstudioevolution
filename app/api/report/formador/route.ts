import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// Formador escrito no relatório (banner "Trainers") → override da turma (rse_turma_overrides).
// Só mexe no formador — as datas da turma ficam como estão (a rota da curadoria grava tudo).
// POST { sigla, programa, turmas: string[], formador }

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { sigla?: string; programa?: string; turmas?: string[]; formador?: string } | null;
  const formador = b?.formador?.trim();
  if (!b?.sigla || !b.programa || !Array.isArray(b.turmas) || b.turmas.length === 0 || !formador) {
    return NextResponse.json({ error: "sigla, programa, turmas e formador são obrigatórios" }, { status: 400 });
  }
  try {
    for (const turma of b.turmas) {
      await db()`
        insert into rse_turma_overrides (sigla, programa, turma, formador, updated_at)
        values (${b.sigla}, ${b.programa}, ${turma}, ${formador}, now())
        on conflict (sigla, programa, turma) do update set formador = excluded.formador, updated_at = excluded.updated_at
      `;
    }
    return NextResponse.json({ ok: true, turmas: b.turmas.length });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
