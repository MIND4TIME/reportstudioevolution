import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizarEdits, scopeKey } from "@/lib/report-edits";

// Edições versionadas do relatório (ADR 0002). Base própria (Neon) — nunca a produção.
// GET  ?sigla&programa&turma… → última versão desse scope (ou null) + nº de versões.
// POST { sigla, programa, turmas, edits } → nova linha (append-only).

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const sigla = sp.get("sigla");
  const programa = sp.get("programa");
  if (!sigla || !programa) return NextResponse.json({ error: "sigla e programa são obrigatórios" }, { status: 400 });
  const key = scopeKey(sigla, programa, sp.getAll("turma"));
  try {
    const rows = (await db()`
      select id, edits, created_at, count(*) over () as versoes
      from report_edits where scope_key = ${key}
      order by created_at desc limit 1
    `) as { id: string; edits: unknown; created_at: string; versoes: string }[];
    const r = rows[0];
    return NextResponse.json(r ? { id: r.id, edits: normalizarEdits(r.edits), createdAt: r.created_at, versoes: Number(r.versoes) } : null);
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { sigla?: string; programa?: string; turmas?: string[]; edits?: unknown } | null;
  if (!body?.sigla || !body.programa || !body.edits) return NextResponse.json({ error: "sigla, programa e edits são obrigatórios" }, { status: 400 });
  const turmas = Array.isArray(body.turmas) ? body.turmas.map(String) : [];
  const edits = normalizarEdits(body.edits);
  try {
    const rows = (await db()`
      insert into report_edits (scope_key, sigla, programa, turmas, edits)
      values (${scopeKey(body.sigla, body.programa, turmas)}, ${body.sigla}, ${body.programa}, ${turmas}, ${JSON.stringify(edits)}::jsonb)
      returning id, created_at
    `) as { id: string; created_at: string }[];
    return NextResponse.json({ id: rows[0].id, createdAt: rows[0].created_at });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
