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
