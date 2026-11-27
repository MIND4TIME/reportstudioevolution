import { NextResponse } from "next/server";
import { db, lerFormadores } from "@/lib/db";
import { contractDB } from "@/lib/supabase";
import { mergeFormadorDatas, turmaKey } from "@/lib/curadoria";
import { paraSigla } from "@/lib/formadores";
import { RgSemLigacao, encontrarCliente, estadoLigacao, rgBookings, rgClients, rgProjects, rgResources, sugerirFormadores, type RgBooking } from "@/lib/resource-guru";

// /curadoria/qualis — sugestão de "quem deu?" para TODAS as turmas de uma vez (coluna da tabela,
// para só validar). Fontes: formador do relatório (correção à mão ou contrato) e bookings do
// Resource Guru na janela de cada turma. Os nomes nas perguntas vêm no GET /api/curadoria/qualis.
// Chave da resposta: "SIGLA PROGRAMA TURMA" (o mesmo identificador que o QUALIS mostra).

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DIA = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const partir = (v: string) => v.split(/\s*[,/&+;]\s*|\s+e\s+/i).map((s) => s.trim()).filter(Boolean);

interface Sug {
  relatorio?: { siglas: string[]; fonte: string };
  rg?: { sigla: string; nome: string; sessoes: number }[];
}

export async function GET() {
  try {
    const turmas = (await db()`
      select sigla, programa, turma, min(submitted_at) as ini, max(submitted_at) as fim
      from rse_responses
      where section = 'evaluation' and sigla is not null and programa is not null and turma is not null
      group by 1, 2, 3
    `) as { sigla: string; programa: string; turma: string; ini: string | Date; fim: string | Date }[];
    const lista = await lerFormadores();
    const siglas = (v: string) => [...new Set(partir(v).map((x) => paraSigla(x, lista).toUpperCase()))];
    const out: Record<string, Sug> = {};
    const chave = (t: { sigla: string; programa: string; turma: string }) => `${t.sigla} ${t.programa} ${t.turma}`.replace(/\s+/g, " ").trim();

    // 1. Formador do relatório (override vence o contrato)
    const siglasCli = [...new Set(turmas.map((t) => t.sigla))];
    const contrato = new Map<string, { formador: string | null; sessao_inicio: string | null; sessao_fim: string | null }>();
    if (siglasCli.length) {
      const { data, error } = await contractDB().from("turma_info").select("sigla, programa, turma, formador, sessao_inicio, sessao_fim").in("sigla", siglasCli);
      if (error) throw error;
      for (const r of data ?? []) contrato.set(turmaKey(r.sigla, r.programa, r.turma), r);
    }
    const overrides = (await db()`
      select sigla, programa, turma, formador, to_char(sessao_inicio,'YYYY-MM-DD') as sessao_inicio, to_char(sessao_fim,'YYYY-MM-DD') as sessao_fim
      from rse_turma_overrides`) as { sigla: string; programa: string; turma: string; formador: string | null; sessao_inicio: string | null; sessao_fim: string | null }[];
    const ovMap = new Map(overrides.map((o) => [turmaKey(o.sigla, o.programa, o.turma), o]));
    for (const t of turmas) {
      const m = mergeFormadorDatas(contrato.get(turmaKey(t.sigla, t.programa, t.turma)), ovMap.get(turmaKey(t.sigla, t.programa, t.turma)));
      if (m.formador) (out[chave(t)] ??= {}).relatorio = { siglas: siglas(m.formador), fonte: m.fonte };
    }

    // 2. Resource Guru: uma leitura de bookings (por blocos de ~1 ano) para todas as turmas
    let rgLigado = false;
    let rgAviso: string | null = null;
    try {
      rgLigado = (await estadoLigacao()).ligado;
      if (rgLigado && turmas.length) {
        const [clientes, projetos, recursos] = await Promise.all([rgClients(), rgProjects(), rgResources()]);
        const projMap = new Map(projetos.map((x) => [x.id, x.name]));
        const recMap = new Map(recursos.map((x) => [x.id, x.name]));
        const inicio = Math.min(...turmas.map((t) => new Date(t.ini).getTime())) - 120 * DIA;
        const fim = Math.min(Math.max(...turmas.map((t) => new Date(t.fim).getTime())) + 14 * DIA, Date.now() + 30 * DIA);
        const bookings: RgBooking[] = [];
        for (let a = inicio; a < fim; a += 360 * DIA) bookings.push(...(await rgBookings(iso(new Date(a)), iso(new Date(Math.min(a + 359 * DIA, fim))))));
        const vistos = new Set<number>();
        const unicos = bookings.filter((b) => (vistos.has(b.id) ? false : (vistos.add(b.id), true)));
        for (const t of turmas) {
          const cliente = encontrarCliente(t.sigla, clientes);
          if (!cliente) continue;
          const desde = iso(new Date(new Date(t.ini).getTime() - 120 * DIA));
          const ate = iso(new Date(new Date(t.fim).getTime() + 14 * DIA));
          const daTurma = unicos.filter((b) => b.start_date >= desde && b.start_date <= ate);
          const sug = sugerirFormadores(daTurma, cliente.id, t.programa, t.turma, projMap, recMap);
          if (sug.length) (out[chave(t)] ??= {}).rg = sug.map((s) => ({ sigla: paraSigla(s.nome, lista).toUpperCase(), nome: s.nome, sessoes: s.sessoes }));
        }
      }
    } catch (e) {
      rgAviso = (e as Error).message;
      if (e instanceof RgSemLigacao) rgLigado = false;
    }

    return NextResponse.json({ sugestoes: out, rgLigado, rgAviso });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
