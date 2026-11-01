import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// Fila "por resolver" do 01/08: linhas de rse_responses sem sigla/programa/turma completos.
// A correção aqui é direta na base própria (não é a produção) — resolve-se o client_raw
// inteiro de uma vez, não linha a linha.

export async function GET() {
  try {
    const grupos = (await db()`
      select case when coalesce(trim(client_raw), '') = '' then '(vazio)' else client_raw end as "clientRaw",
             count(*)::int as count,
             min(submitted_at) as "primeiraSubmissao",
             max(submitted_at) as "ultimaSubmissao"
      from rse_responses
      where sigla is null or programa is null or turma is null
      group by 1
      order by count desc
    `) as { clientRaw: string; count: number; primeiraSubmissao: Date | null; ultimaSubmissao: Date | null }[];

    // Siglas/programas já conhecidos — para sugerir na correção, sem ter de adivinhar.
    const [siglas, programas] = await Promise.all([
      db()`select distinct sigla from rse_responses where sigla is not null and programa is not null order by 1`,
      db()`select distinct programa from rse_responses where sigla is not null and programa is not null order by 1`,
    ]);

    return NextResponse.json({
      grupos,
      totalLinhas: grupos.reduce((acc, g) => acc + g.count, 0),
      siglasConhecidas: siglas.map((r) => r.sigla as string),
      programasConhecidos: programas.map((r) => r.programa as string),
    });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { clientRaw, sigla, programa, turma } = body as { clientRaw?: string; sigla?: string; programa?: string; turma?: string };
    if (!clientRaw || !sigla?.trim() || !programa?.trim() || !turma?.trim()) {
      return NextResponse.json({ error: "sigla, programa e turma são obrigatórios" }, { status: 400 });
    }

    const updates = { sigla: sigla.trim().toUpperCase(), programa: programa.trim().toUpperCase(), turma: turma.trim() };
    const vazio = clientRaw === "(vazio)";
    const updated = await db()`
      update rse_responses set sigla = ${updates.sigla}, programa = ${updates.programa}, turma = ${updates.turma}
      where case when ${vazio} then coalesce(trim(client_raw), '') = '' else client_raw = ${clientRaw} end
      returning 1
    `;
    const count = updated.length;

    return NextResponse.json({ ok: true, linhasAtualizadas: count ?? 0 });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
