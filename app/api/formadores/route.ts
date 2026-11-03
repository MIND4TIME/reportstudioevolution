import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// Lista de formadores para escolher (só leitura). Gerir a lista é nas Definições
// (POST /api/curadoria/relatorio acao formador-add / formador-del, atrás da password das Definições).
export async function GET() {
  try {
    const rows = (await db()`select nome from report_formadores order by lower(nome)`) as { nome: string }[];
    return NextResponse.json({ formadores: rows.map((r) => r.nome) });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
