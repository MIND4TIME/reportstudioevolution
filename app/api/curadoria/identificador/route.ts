import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

// Fila "por resolver" do 01/08: linhas de rse_responses sem sigla/programa/turma completos.
// A correção aqui é direta na base própria (não é a produção) — resolve-se o client_raw
// inteiro de uma vez, não linha a linha.

const PAGE_SIZE = 1000;

export async function GET() {
  try {
    const grupos = new Map<string, { clientRaw: string; count: number; primeiraSubmissao: string | null; ultimaSubmissao: string | null }>();

    let from = 0;
    for (;;) {
      const { data, error } = await supabase
        .from("rse_responses")
        .select("client_raw, submitted_at")
        .or("sigla.is.null,programa.is.null,turma.is.null")
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;

      for (const r of data) {
        const clientRaw = r.client_raw?.trim() ? r.client_raw : "(vazio)";
        const existing = grupos.get(clientRaw);
        const submittedAt = r.submitted_at as string | null;
        if (!existing) {
          grupos.set(clientRaw, { clientRaw, count: 1, primeiraSubmissao: submittedAt, ultimaSubmissao: submittedAt });
        } else {
          existing.count += 1;
          if (submittedAt && (!existing.primeiraSubmissao || submittedAt < existing.primeiraSubmissao)) existing.primeiraSubmissao = submittedAt;
          if (submittedAt && (!existing.ultimaSubmissao || submittedAt > existing.ultimaSubmissao)) existing.ultimaSubmissao = submittedAt;
        }
      }

      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    // Siglas/programas já conhecidos — para sugerir na correção, sem ter de adivinhar.
    const siglasConhecidas = new Set<string>();
    const programasConhecidos = new Set<string>();
    let from2 = 0;
    for (;;) {
      const { data, error } = await supabase
        .from("rse_responses")
        .select("sigla, programa")
        .not("sigla", "is", null)
        .not("programa", "is", null)
        .range(from2, from2 + PAGE_SIZE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      for (const r of data) {
        siglasConhecidas.add(r.sigla as string);
        programasConhecidos.add(r.programa as string);
      }
      if (data.length < PAGE_SIZE) break;
      from2 += PAGE_SIZE;
    }

    const lista = [...grupos.values()].sort((a, b) => b.count - a.count);
    return NextResponse.json({
      grupos: lista,
      totalLinhas: lista.reduce((acc, g) => acc + g.count, 0),
      siglasConhecidas: [...siglasConhecidas].sort(),
      programasConhecidos: [...programasConhecidos].sort(),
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
    const builder = supabase.from("rse_responses").update(updates, { count: "exact" });
    const { error, count } =
      clientRaw === "(vazio)" ? await builder.or("client_raw.is.null,client_raw.eq.") : await builder.eq("client_raw", clientRaw);
    if (error) throw error;

    return NextResponse.json({ ok: true, linhasAtualizadas: count ?? 0 });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
