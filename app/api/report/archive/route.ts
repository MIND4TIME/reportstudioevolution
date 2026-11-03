import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { periodoFrom } from "@/lib/report";

// Arquivo do seletor (report_archived_scopes, base própria) — como o 🗄 do index.html antigo.
// Granularidade: cliente | cliente+programa | cliente+período (null = todos nessa dimensão).
// Arquivar só esconde do seletor; não apaga respostas. O GET devolve, para cada entrada, os
// identificadores completos que ela esconde ("BRISA P365 T1 jan.26").

export async function GET() {
  try {
    const [arquivados, turmas] = await Promise.all([
      db()`select id, cliente, programa, periodo, created_at from report_archived_scopes order by created_at desc`,
      db()`
        select sigla, programa, turma, min(submitted_at) as submitted_at
        from rse_responses
        where sigla is not null and programa is not null and turma is not null
        group by sigla, programa, turma
      `,
    ]);
    const comPeriodo = (turmas as { sigla: string; programa: string; turma: string; submitted_at: Date | string | null }[]).map((t) => {
      const sub = t.submitted_at instanceof Date ? t.submitted_at.toISOString() : t.submitted_at;
      return { ...t, periodo: periodoFrom(t.turma, sub)?.label ?? null };
    });
    const out = (arquivados as { id: string; cliente: string; programa: string | null; periodo: string | null; created_at: string }[]).map((a) => ({
      ...a,
      identificadores: comPeriodo
        .filter((t) => t.sigla === a.cliente && (a.programa === null || t.programa === a.programa) && (a.periodo === null || t.periodo === a.periodo))
        .map((t) => `${t.sigla} ${t.programa} ${t.turma}`)
        .sort(),
    }));
    return NextResponse.json(out);
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { cliente?: string; programa?: string | null; periodo?: string | null } | null;
  if (!b?.cliente) return NextResponse.json({ error: "cliente é obrigatório" }, { status: 400 });
  try {
    const rows = (await db()`
      insert into report_archived_scopes (cliente, programa, periodo)
      values (${b.cliente}, ${b.programa ?? null}, ${b.periodo ?? null})
      returning id
    `) as { id: string }[];
    return NextResponse.json({ id: rows[0].id }, { status: 201 });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id é obrigatório" }, { status: 400 });
  try {
    await db()`delete from report_archived_scopes where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
