import { NextRequest, NextResponse } from "next/server";
import { db, lerFormadores } from "@/lib/db";
import { contractDB } from "@/lib/supabase";
import { mergeFormadorDatas } from "@/lib/curadoria";
import { paraSigla } from "@/lib/formadores";

// /curadoria/qualis — sugestão de "quem deu?" para uma turma. Só sugere: quem escolhe é o Gonçalo.
// GET ?ident=SIGLA PROGRAMA TURMA → siglas sugeridas pelo formador do relatório
//   (correção à mão ou contrato).
// (os nomes nas perguntas — "O formador Gonçalo Fidalgo…" — já vêm no GET /api/curadoria/qualis)

export const dynamic = "force-dynamic";

/** "DS / GF", "DS, GF", "Dulce Silva & Gonçalo Fidalgo" → ["DS", "GF"] */
const partir = (v: string) => v.split(/\s*[,/&+;]\s*|\s+e\s+/i).map((s) => s.trim()).filter(Boolean);

export async function GET(req: NextRequest) {
  const ident = req.nextUrl.searchParams.get("ident")?.trim().replace(/\s+/g, " ");
  if (!ident) return NextResponse.json({ error: "Falta ident." }, { status: 400 });
  const p = ident.split(" ");
  if (p.length < 3) return NextResponse.json({ relatorio: null });
  const [sigla, programa] = p;
  const turma = p.slice(2).join(" ");

  try {
    const lista = await lerFormadores();
    const siglas = (v: string) => [...new Set(partir(v).map((x) => paraSigla(x, lista).toUpperCase()))];

    // 1. Formador do relatório (override vence o contrato)
    const [contrato, override] = await Promise.all([
      contractDB().from("turma_info").select("formador, sessao_inicio, sessao_fim").eq("sigla", sigla).eq("programa", programa).eq("turma", turma).maybeSingle(),
      db()`select formador, to_char(sessao_inicio,'YYYY-MM-DD') as sessao_inicio, to_char(sessao_fim,'YYYY-MM-DD') as sessao_fim
           from rse_turma_overrides where sigla = ${sigla} and programa = ${programa} and turma = ${turma}`,
    ]);
    const m = mergeFormadorDatas(contrato.data ?? undefined, (override[0] as never) ?? undefined);
    const relatorio = m.formador ? { siglas: siglas(m.formador), fonte: m.fonte, texto: m.formador } : null;

    return NextResponse.json({ relatorio });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
