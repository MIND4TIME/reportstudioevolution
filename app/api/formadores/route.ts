import { NextResponse } from "next/server";
import { lerFormadores } from "@/lib/db";

// Lista de formadores (sigla + nome completo), só leitura. Gerir a lista é nas Definições
// (POST /api/curadoria/relatorio acao formador-guardar / formador-del, atrás da password das Definições).
export async function GET() {
  try {
    return NextResponse.json({ formadores: await lerFormadores() });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
