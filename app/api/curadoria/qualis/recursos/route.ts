import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// Recursos apagados no Resource Guru → sigla do formador (tabela rg_recursos_apagados), para a
// sugestão de "quem deu?" do QUALIS não os perder. GET lista; POST { resourceId, sigla } grava;
// DELETE { resourceId } apaga. Atrás da password das Definições (proxy.ts: /api/curadoria).

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db()`select resource_id as "resourceId", sigla from rg_recursos_apagados order by resource_id`;
  return NextResponse.json({ recursos: rows });
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { resourceId?: number; sigla?: string } | null;
  const id = Number(b?.resourceId);
  const sigla = b?.sigla?.trim().toUpperCase();
  if (!Number.isInteger(id) || id <= 0 || !sigla) return NextResponse.json({ error: "resourceId e sigla são obrigatórios" }, { status: 400 });
  await db()`insert into rg_recursos_apagados (resource_id, sigla) values (${id}, ${sigla})
             on conflict (resource_id) do update set sigla = excluded.sigla, updated_at = now()`;
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { resourceId?: number } | null;
  if (!b?.resourceId) return NextResponse.json({ error: "resourceId é obrigatório" }, { status: 400 });
  await db()`delete from rg_recursos_apagados where resource_id = ${Number(b.resourceId)}`;
  return NextResponse.json({ ok: true });
}
