import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  RgSemLigacao,
  encontrarCliente,
  estadoLigacao,
  rgBookings,
  rgClients,
  rgProjects,
  rgResources,
  sugerirFormadores,
} from "@/lib/resource-guru";

// Sugestão de formador por turma a partir do que está booked no Resource Guru.
// GET ?sigla&programa&turma… (sem turma = todas as do programa). Só sugere — quem decide é
// o humano (botão "usar" no relatório grava em rse_turma_overrides).
// Janela de bookings: 4 meses antes da 1.ª resposta da turma até 2 semanas depois da última.

const DIA = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const sigla = sp.get("sigla");
  const programa = sp.get("programa");
  if (!sigla || !programa) return NextResponse.json({ error: "sigla e programa são obrigatórios" }, { status: 400 });
  const filtro = sp.getAll("turma");

  try {
    const { ligado } = await estadoLigacao();
    if (!ligado) return NextResponse.json({ ligado: false, turmas: [] });

    const turmas = (await db()`
      select turma, min(submitted_at) as ini, max(submitted_at) as fim
      from rse_responses
      where sigla = ${sigla} and programa = ${programa} and turma is not null
        and (${filtro.length === 0} or turma = any(${filtro}))
      group by turma order by turma
    `) as { turma: string; ini: string | Date; fim: string | Date }[];
    if (turmas.length === 0) return NextResponse.json({ ligado: true, turmas: [] });

    const [clientes, projetos, recursos] = await Promise.all([rgClients(), rgProjects(), rgResources()]);
    const cliente = encontrarCliente(sigla, clientes);
    if (!cliente) return NextResponse.json({ ligado: true, clienteRg: null, turmas: turmas.map((t) => ({ turma: t.turma, sugestoes: [] })) });

    const ini = Math.min(...turmas.map((t) => new Date(t.ini).getTime())) - 120 * DIA;
    const fim = Math.min(Math.max(...turmas.map((t) => new Date(t.fim).getTime())) + 14 * DIA, ini + 364 * DIA);
    const bookings = await rgBookings(iso(new Date(ini)), iso(new Date(fim)));

    const projMap = new Map(projetos.map((p) => [p.id, p.name]));
    const recMap = new Map(recursos.map((r) => [r.id, r.name]));
    const out = turmas.map((t) => {
      // Por turma, só os bookings até 2 semanas depois da última resposta dessa turma.
      const limite = iso(new Date(new Date(t.fim).getTime() + 14 * DIA));
      const desde = iso(new Date(new Date(t.ini).getTime() - 120 * DIA));
      const daTurma = bookings.filter((b) => b.start_date >= desde && b.start_date <= limite);
      return { turma: t.turma, sugestoes: sugerirFormadores(daTurma, cliente.id, programa, t.turma, projMap, recMap) };
    });
    return NextResponse.json({ ligado: true, clienteRg: cliente.name, turmas: out });
  } catch (e: unknown) {
    if (e instanceof RgSemLigacao) return NextResponse.json({ ligado: false, turmas: [], aviso: e.message });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
