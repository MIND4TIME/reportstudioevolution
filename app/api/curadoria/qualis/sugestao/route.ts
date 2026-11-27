import { NextRequest, NextResponse } from "next/server";
import { db, lerFormadores } from "@/lib/db";
import { contractDB } from "@/lib/supabase";
import { mergeFormadorDatas } from "@/lib/curadoria";
import { paraSigla } from "@/lib/formadores";
import { RgSemLigacao, encontrarCliente, estadoLigacao, rgBookings, rgClients, rgProjects, rgResources, sugerirFormadoresTurma } from "@/lib/resource-guru";

// /curadoria/qualis — sugestão de "quem deu?" para uma turma. Só sugere: quem escolhe é o Gonçalo.
// GET ?ident=SIGLA PROGRAMA TURMA → siglas sugeridas por fonte:
//   relatorio: formador do relatório (correção à mão ou contrato/Resource Guru sincronizado)
//   rg:        quem está booked no Resource Guru na janela da turma (mais sessões primeiro)
// (os nomes nas perguntas — "O formador Gonçalo Fidalgo…" — já vêm no GET /api/curadoria/qualis)

export const dynamic = "force-dynamic";

const DIA = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** "DS / GF", "DS, GF", "Dulce Silva & Gonçalo Fidalgo" → ["DS", "GF"] */
const partir = (v: string) => v.split(/\s*[,/&+;]\s*|\s+e\s+/i).map((s) => s.trim()).filter(Boolean);

export async function GET(req: NextRequest) {
  const ident = req.nextUrl.searchParams.get("ident")?.trim().replace(/\s+/g, " ");
  if (!ident) return NextResponse.json({ error: "Falta ident." }, { status: 400 });
  const p = ident.split(" ");
  if (p.length < 3) return NextResponse.json({ relatorio: null, rg: null });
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

    // 2. Resource Guru (se ligado): bookings do cliente na janela das respostas desta turma
    let rg: { ligado: boolean; cliente?: string | null; sugestoes?: { sigla: string; nome: string; sessoes: number }[]; aviso?: string } = { ligado: false };
    try {
      const { ligado } = await estadoLigacao();
      if (ligado) {
        const [t] = (await db()`
          select min(submitted_at) as ini, max(submitted_at) as fim from rse_responses
          where sigla = ${sigla} and programa = ${programa} and turma = ${turma}`) as { ini: string | Date | null; fim: string | Date | null }[];
        if (!t?.ini) rg = { ligado: true, cliente: null, sugestoes: [], aviso: "Sem respostas com esta turma para saber as datas." };
        else {
          const [clientes, projetos, recursos, apagados] = await Promise.all([
            rgClients(),
            rgProjects(),
            rgResources(),
            db()`select resource_id, sigla from rg_recursos_apagados`.then((r) => r as { resource_id: number; sigla: string }[]),
          ]);
          const cliente = encontrarCliente(sigla, clientes);
          if (!cliente) rg = { ligado: true, cliente: null, sugestoes: [] };
          else {
            const ini = new Date(new Date(t.ini).getTime() - 150 * DIA);
            const fim = new Date(Math.min(new Date(t.fim ?? t.ini).getTime() + 14 * DIA, ini.getTime() + 364 * DIA));
            const bookings = await rgBookings(iso(ini), iso(fim));
            const recMap = new Map<number, string>([...recursos.map((x) => [x.id, x.name] as [number, string]), ...apagados.map((a) => [a.resource_id, a.sigla] as [number, string])]);
            const r = sugerirFormadoresTurma(bookings, cliente.id, { sigla, programa, turma, ini: t.ini, fim: t.fim ?? t.ini }, new Map(projetos.map((x) => [x.id, x.name])), recMap);
            // "sessoes" aqui é o peso (bookings pesados por projeto/notas/proximidade), arredondado
            rg = { ligado: true, cliente: cliente.name, sugestoes: r.candidatos.slice(0, 4).map((c) => ({ sigla: paraSigla(c.nome, lista).toUpperCase(), nome: c.nome, sessoes: Math.round(c.peso) })) };
          }
        }
      }
    } catch (e) {
      rg = { ligado: !(e instanceof RgSemLigacao), aviso: (e as Error).message };
    }

    return NextResponse.json({ relatorio, rg });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
