import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { aplicarRegrasQualis, mediaQualis, regrasQualis, turmasQualis } from "@/lib/qualis";

// /curadoria/qualis — gestão das turmas que vão para a folha "Cursos Todos" do QUALIS.
// GET: turmas tal como vêm das respostas (antes das regras) + regras + resultado final.
// POST: grava (upsert) a regra de uma turma. DELETE: retira a regra (a turma volta ao normal).
// Está atrás da password das Definições (proxy.ts: /api/curadoria). Nunca altera rse_responses.

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [turmas, regras] = await Promise.all([turmasQualis(), regrasQualis()]);
    const final = aplicarRegrasQualis(turmas, regras);
    const resumo = (t: { nps: number[]; formador: number[]; porFormador: Record<string, number[]> }) => ({
      nps: mediaQualis(t.nps),
      formador: mediaQualis(t.formador),
      porFormador: Object.fromEntries(Object.entries(t.porFormador ?? {}).map(([n, a]) => [n, mediaQualis(a)])),
    });
    return NextResponse.json({
      origem: turmas.map((t) => ({ ident: t.ident, primeira: t.primeira, submissoes: t.submissoes, ...resumo(t) })),
      final: final.turmas.map((t) => ({
        ident: t.ident, primeira: t.primeira, submissoes: t.submissoes, manual: t.manual, fixo: t.fixo, quem: t.quem, juntou: t.juntou, ...resumo(t),
      })),
      excluidas: final.excluidas,
      regras,
    });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 5 ? Math.round(n * 10) / 10 : NaN;
};
const txt = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().replace(/\s+/g, " ") : null);

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const ident = txt(b.ident);
    if (!ident) return NextResponse.json({ error: "Falta o identificador da turma." }, { status: 400 });
    const novoIdent = txt(b.novoIdent);
    if (novoIdent && novoIdent === ident) return NextResponse.json({ error: "O identificador novo é igual ao atual." }, { status: 400 });
    const nps = num(b.nps), formador = num(b.formador);
    if (Number.isNaN(nps) || Number.isNaN(formador)) return NextResponse.json({ error: "Os valores têm de ser números entre 0 e 5." }, { status: 400 });
    const manual = b.manual === true;
    let mes = txt(b.mes);
    if (mes) mes = mes.replace(/[^0-9]/g, "");
    if (mes && !/^\d{6}$/.test(mes)) return NextResponse.json({ error: "O mês tem de ser AAAA-MM." }, { status: 400 });
    if (manual && !mes) return NextResponse.json({ error: "Uma turma adicionada à mão precisa do mês (para o OP_ID)." }, { status: 400 });
    // "ds,gf" / "DS GF" / "DS; GF" → "DS, GF"
    const quem = txt(b.quem)?.toUpperCase().split(/[\s,;/]+/).filter(Boolean).join(", ") || null;
    await db()`
      insert into qualis_turmas (ident, novo_ident, excluida, manual, mes, nps, formador, quem, nota)
      values (${ident}, ${novoIdent}, ${b.excluida === true}, ${manual}, ${mes}, ${nps}, ${formador}, ${quem}, ${txt(b.nota)})
      on conflict (ident) do update set
        novo_ident = excluded.novo_ident, excluida = excluded.excluida, manual = excluded.manual, mes = excluded.mes,
        nps = excluded.nps, formador = excluded.formador, quem = excluded.quem, nota = excluded.nota, updated_at = now()`;
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { ident } = (await req.json()) as { ident?: string };
    if (!ident) return NextResponse.json({ error: "Falta o identificador." }, { status: 400 });
    await db()`delete from qualis_turmas where ident = ${ident}`;
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
