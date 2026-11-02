import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// Arquivo do seletor (report_archived_scopes, base própria) — como o 🗄 do index.html antigo.
// Granularidade: cliente | cliente+programa | cliente+período (null = todos nessa dimensão).
// Arquivar só esconde do seletor; não apaga respostas.

export async function GET() {
  try {
    const rows = await db()`select id, cliente, programa, periodo, created_at from report_archived_scopes order by created_at desc`;
    return NextResponse.json(rows);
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
