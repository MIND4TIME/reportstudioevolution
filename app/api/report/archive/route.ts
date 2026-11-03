import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { periodoFrom } from "@/lib/report";

// Arquivo do seletor (report_archived_scopes, base própria) — como o 🗄 do index.html antigo.
// Granularidade: cliente | +programa | +período | +turma (null = todos nessa dimensão).
// Arquivar só esconde do seletor; não apaga respostas.
// GET → arquivados agrupados por cliente, uma linha por programa + código de turma ("P365 T1");
//       se o mesmo código existir em vários períodos, a linha traz as opções (seletor na UI).
// DELETE ?id&turma → desarquiva só essa turma; as outras do mesmo arquivo continuam arquivadas.

interface Entrada {
  id: string;
  cliente: string;
  programa: string | null;
  periodo: string | null;
  turma: string | null;
  created_at: string;
}
interface TurmaComPeriodo {
  sigla: string;
  programa: string;
  turma: string;
  periodo: string | null;
  sortKey: number;
}

async function turmasComPeriodo(): Promise<TurmaComPeriodo[]> {
  const rows = (await db()`
    select sigla, programa, turma, min(submitted_at) as submitted_at
    from rse_responses where sigla is not null and programa is not null and turma is not null
    group by sigla, programa, turma`) as { sigla: string; programa: string; turma: string; submitted_at: Date | string | null }[];
  return rows.map((t) => {
    const p = periodoFrom(t.turma, t.submitted_at instanceof Date ? t.submitted_at.toISOString() : t.submitted_at);
    return { sigla: t.sigla, programa: t.programa, turma: t.turma, periodo: p?.label ?? null, sortKey: p?.sortKey ?? 0 };
  });
}

const cobre = (a: Entrada, t: TurmaComPeriodo) =>
  t.sigla === a.cliente && (a.programa === null || t.programa === a.programa) && (a.periodo === null || t.periodo === a.periodo) && (a.turma === null || t.turma === a.turma);

/** "T1 jan.26" → "T1" (o código; o resto é o período). */
const codigo = (turma: string) => turma.trim().split(/\s+/)[0];

export async function GET() {
  try {
    const [rawEntradas, turmas] = await Promise.all([
      db()`select id, cliente, programa, periodo, turma, created_at from report_archived_scopes order by created_at desc`,
      turmasComPeriodo(),
    ]);
    const entradas = rawEntradas as Entrada[];
    const porCliente = new Map<string, Map<string, { programa: string; codigo: string; opcoes: { turma: string; periodo: string | null; sortKey: number; entradaId: string }[] }>>();
    const vazias: { cliente: string; entradaId: string; descricao: string }[] = [];
    for (const e of entradas) {
      const cobertas = turmas.filter((t) => cobre(e, t));
      if (cobertas.length === 0) {
        vazias.push({ cliente: e.cliente, entradaId: e.id, descricao: [e.programa, e.turma ?? e.periodo].filter(Boolean).join(" ") || "tudo" });
        continue;
      }
      for (const t of cobertas) {
        const linhas = porCliente.get(t.sigla) ?? new Map();
        const k = `${t.programa}|${codigo(t.turma)}`;
        const linha = linhas.get(k) ?? { programa: t.programa, codigo: codigo(t.turma), opcoes: [] };
        if (!linha.opcoes.some((o: { turma: string }) => o.turma === t.turma)) linha.opcoes.push({ turma: t.turma, periodo: t.periodo, sortKey: t.sortKey, entradaId: e.id });
        linhas.set(k, linha);
        porCliente.set(t.sigla, linhas);
      }
    }
    const clientes = [...porCliente.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "pt"))
      .map(([cliente, linhas]) => ({
        cliente,
        linhas: [...linhas.values()]
          .map((l) => ({ ...l, opcoes: l.opcoes.sort((a, b) => b.sortKey - a.sortKey) }))
          .sort((a, b) => a.programa.localeCompare(b.programa) || a.codigo.localeCompare(b.codigo, "pt", { numeric: true })),
      }));
    return NextResponse.json({ clientes, vazias, total: entradas.length });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { cliente?: string; programa?: string | null; periodo?: string | null; turma?: string | null } | null;
  if (!b?.cliente) return NextResponse.json({ error: "cliente é obrigatório" }, { status: 400 });
  try {
    const rows = (await db()`
      insert into report_archived_scopes (cliente, programa, periodo, turma)
      values (${b.cliente}, ${b.programa ?? null}, ${b.periodo ?? null}, ${b.turma ?? null})
      returning id`) as { id: string }[];
    return NextResponse.json({ id: rows[0].id }, { status: 201 });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const turma = req.nextUrl.searchParams.get("turma");
  if (!id) return NextResponse.json({ error: "id é obrigatório" }, { status: 400 });
  try {
    const [e] = (await db()`select id, cliente, programa, periodo, turma, created_at from report_archived_scopes where id = ${id}`) as Entrada[];
    if (!e) return NextResponse.json({ ok: true });
    await db()`delete from report_archived_scopes where id = ${id}`;
    if (turma && e.turma === null) {
      // O arquivo cobria várias turmas: as outras continuam arquivadas, agora uma a uma.
      const outras = (await turmasComPeriodo()).filter((t) => cobre(e, t) && t.turma !== turma);
      for (const t of outras) {
        await db()`insert into report_archived_scopes (cliente, programa, periodo, turma) values (${t.sigla}, ${t.programa}, ${t.periodo}, ${t.turma})`;
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
