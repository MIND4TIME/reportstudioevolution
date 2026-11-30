// Lógica pura de sugestão de formador a partir de bookings do Resource Guru (sem DB/rede —
// testável à parte). Matching portado da m4t-op (lib/resourceGuru.ts).

export interface RgClient {
  id: number;
  name: string;
}
export interface RgProject {
  id: number;
  name: string;
  client_id: number | null;
}
export interface RgResource {
  id: number;
  name: string;
}
export interface RgBooking {
  id: number;
  resource_id: number;
  client_id: number | null;
  project_id: number | null;
  start_date: string;
  end_date: string;
  details: string | null;
}

// ── Matching (portado da m4t-op) ────────────────────────────────────────────────────────
// Siglas do Tally cujo nome não bate com o nome do cliente no RG (validadas na m4t-op).
const SIGLA_OVERRIDES: Record<string, string> = { CAET: "CAET_AUTO", GE: "GOLDENERGY", MCT: "MCOUTINHO", SBOCK: "SUPERBOCK" };

export function encontrarCliente(sigla: string, clientes: RgClient[]): RgClient | null {
  const s = (SIGLA_OVERRIDES[sigla.toUpperCase()] ?? sigla).toUpperCase();
  const exato = clientes.find((c) => c.name.trim().toUpperCase() === s);
  if (exato) return exato;
  const parecidos = clientes.filter((c) => {
    const n = c.name.trim().toUpperCase();
    return n.includes(s) || s.includes(n);
  });
  return parecidos.length === 1 ? parecidos[0] : null;
}

/** Bookings que não são sessões de formação (reuniões internas, calls, feedback). */
const NAO_E_SESSAO = /reuni|call|feedback|alinhamento|diagn[oó]stico|prep\b|kick.?off/i;

const norm = (s: string) => s.replace(/[^A-Za-z0-9&]/g, "").toUpperCase();

export interface Sugestao {
  nome: string;
  sessoes: number;
}

/** Quem está booked para dar a turma: bookings do cliente na janela da turma, de preferência
 * com o programa e o código da turma (T1, T2…) no texto do booking/projeto; conta sessões por
 * pessoa, ignorando reuniões/calls. Devolve por ordem (mais sessões primeiro). */
export function sugerirFormadores(
  bookings: RgBooking[],
  clienteId: number,
  programa: string,
  turma: string,
  projetos: Map<number, string>,
  recursos: Map<number, string>,
): Sugestao[] {
  const codigoTurma = norm(turma.trim().split(/\s+/)[0] ?? "");
  const prog = norm(programa);
  const texto = (b: RgBooking) => norm(`${b.details ?? ""} ${b.project_id != null ? (projetos.get(b.project_id) ?? "") : ""}`);
  let cand = bookings.filter((b) => b.client_id === clienteId && !NAO_E_SESSAO.test(b.details ?? ""));
  const comPrograma = cand.filter((b) => texto(b).includes(prog));
  if (comPrograma.length > 0) cand = comPrograma;
  if (/^T\d+$/.test(codigoTurma)) {
    const comTurma = cand.filter((b) => texto(b).includes(codigoTurma) || norm(b.details ?? "").includes(`TURMA${codigoTurma.slice(1)}`));
    if (comTurma.length > 0) cand = comTurma;
  }
  const contagem = new Map<string, number>();
  for (const b of cand) {
    const nome = recursos.get(b.resource_id);
    if (nome) contagem.set(nome, (contagem.get(nome) ?? 0) + 1);
  }
  return [...contagem.entries()].map(([nome, sessoes]) => ({ nome, sessoes })).sort((a, b) => b.sessoes - a.sessoes);
}

// ── Sugestão de formador por turma (QUALIS) ─────────────────────────────────────────────
// Mais precisa do que contar sessões: pesa cada booking do cliente pela forma como bate com a turma.
// Medido a 27 nov 2026 contra o "quem deu?" já preenchido na folha Cursos Todos (94 turmas):
// contar sessões acertava 51; isto acerta 76 (+10 parciais). Com margem ≥ 3 sobre o 2.º: 62/71.
//   - projeto: programa (P365, EL, CIO…), ano ("25"/"26"), intervalo de turmas ("T5-T10"),
//     subcliente (LEROY_PNV ↔ projetos "VNP"/"PNV"); o que contradiz a turma pesa negativo.
//   - notas do booking: começa pelo código da turma ("T3 #2") → muito forte; outra turma → fraco.
//   - proximidade: sessões até 3 semanas antes da 1.ª resposta (o fim do programa) pesam a dobrar.

export interface TurmaAlvo {
  sigla: string;
  programa: string;
  turma: string;
  ini: string | Date;
  fim: string | Date;
}

export interface Candidato {
  nome: string; // nome do recurso (ou sigla, para recursos apagados mapeados)
  peso: number;
}

const DIA_MS = 86_400_000;

function anoDaTurma(turma: string): number | null {
  const m = turma.toLowerCase().match(/([a-z]{3})\.?\s*(\d{2})\s*$/);
  return m ? Number(m[2]) : null;
}

function pesoProjeto(t: TurmaAlvo, nome: string | undefined): number {
  if (!nome) return 0;
  const p = nome.toUpperCase();
  let s = 0;
  const prog = t.programa.toUpperCase().replace("365", "");
  if (prog && p.includes(prog)) s += 2;
  const ano = anoDaTurma(t.turma);
  const anos = [...p.matchAll(/\b(?:20)?(\d{2})\b/g)].map((m) => Number(m[1]));
  if (ano != null && anos.length) s += anos.includes(ano) ? 2 : -3;
  const codigo = t.turma.toUpperCase().match(/^[TCMGA](\d+)/);
  const faixa = p.match(/T(\d+)\s*-\s*T?(\d+)/);
  if (codigo && faixa) {
    const n = Number(codigo[1]);
    s += n >= Number(faixa[1]) && n <= Number(faixa[2]) ? 2 : -3;
  }
  const vnp = /VNP|PNV/.test(p);
  if (t.sigla.includes("_")) s += vnp ? 2 : -2;
  else if (vnp) s -= 2;
  return s;
}

/** Candidatos a formador de uma turma, por peso (maior primeiro), + a proposta (≥ 70% do 1.º) e a margem
 *  da proposta sobre o melhor candidato de fora (≥ 3 → "provável"; abaixo → "dúvida"). */
export function sugerirFormadoresTurma(
  bookings: RgBooking[],
  clienteId: number,
  t: TurmaAlvo,
  projetos: Map<number, string>,
  recursos: Map<number, string>,
): { candidatos: Candidato[]; proposta: string[]; margem: number } {
  const ini = new Date(t.ini).getTime();
  const fim = new Date(t.fim ?? t.ini).getTime();
  const desde = ini - 150 * DIA_MS;
  const ate = fim + 14 * DIA_MS;
  const codigo = t.turma.toUpperCase().match(/^([TCMGA]\d+)/)?.[1] ?? null;
  const pesos = new Map<string, number>();
  for (const b of bookings) {
    if (b.client_id !== clienteId) continue;
    const dia = new Date(b.start_date).getTime();
    if (dia < desde || dia > ate) continue;
    const det = (b.details ?? "").toUpperCase();
    if (NAO_E_SESSAO.test(det) || /MEETING/.test(det)) continue;
    const nome = recursos.get(b.resource_id) ?? `recurso apagado #${b.resource_id}`;
    let w = 1 + Math.max(0, pesoProjeto(t, b.project_id != null ? projetos.get(b.project_id) : undefined));
    if (codigo && new RegExp(`^\\s*${codigo}\\b`).test(det)) w += 3;
    else if (codigo && /^\s*[TCMGA]\d+\b/.test(det)) w *= 0.2; // booking de outra turma
    const dias = (ini - dia) / DIA_MS;
    w *= dias >= -1 && dias <= 21 ? 2 : dias <= 60 ? 1 : 0.5;
    pesos.set(nome, (pesos.get(nome) ?? 0) + w);
  }
  const candidatos = [...pesos.entries()].map(([nome, peso]) => ({ nome, peso: Math.round(peso * 10) / 10 })).sort((a, b) => b.peso - a.peso);
  if (!candidatos.length) return { candidatos, proposta: [], margem: 0 };
  const topo = candidatos[0].peso;
  const prop = candidatos.filter((c) => c.peso >= topo * 0.7);
  const fora = candidatos.filter((c) => c.peso < topo * 0.7);
  const margem = fora.length ? Math.min(...prop.map((c) => c.peso)) / fora[0].peso : 99;
  return { candidatos, proposta: prop.map((c) => c.nome), margem: Math.round(margem * 10) / 10 };
}
