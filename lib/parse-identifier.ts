// Parsing único do identifier "SIGLA PROGRAMA TURMA mês.AA" (decisão Q4 do ticket 01 —
// consolida os 6 sítios que faziam split(/\s+/) à mão no m4t-op, sem normalização Unicode).
// Nunca descarta (Q3 do 01): partes que faltam ficam null, não impedem o resto.

export interface ParsedIdentifier {
  sigla: string | null;
  programa: string | null;
  turma: string | null; // inclui o período (ex: "T6 mai. 26"), mesmo shape do public.survey_responses
  raw: string;
}

/** Remove caracteres de controlo/formatação Unicode (ex: U+0016) que \s não apanha, colapsa espaços. */
function normalizeWhitespace(input: string): string {
  return input
    // Espaço mal codificado no link do ?client= ("T4%3jun. 26", "T5%7jul. 26", "%20").
    .replace(/%20|%[0-9A-Fa-f](?![0-9A-Fa-f])/g, " ")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseIdentifier(clientRaw: string | null | undefined): ParsedIdentifier {
  const raw = clientRaw ?? "";
  if (!raw.trim()) return { sigla: null, programa: null, turma: null, raw };

  const tokens = normalizeWhitespace(raw).split(" ").filter(Boolean);
  // sigla/programa em maiúsculas — mesma convenção do parseIdentifier de produção (lib/tallyApi.ts).
  const sigla = tokens[0] ? tokens[0].toUpperCase() : null;
  const programa = tokens[1] ? tokens[1].toUpperCase() : null;
  const turma = tokens.length >= 3 ? tokens.slice(2).join(" ") : null;

  return { sigla, programa, turma, raw };
}

export interface PropostaIdentificador {
  sigla: string;
  programa: string;
  turma: string;
}

/**
 * Propõe a tradução de um ?client= mal formado para sigla/programa/turma — só proposta, a regra
 * só existe depois de confirmada à mão. Partes que não consegue deduzir ficam vazias.
 * - "aegonsantanderT2" → turma "T2" colada ao fim; sigla = sigla conhecida mais longa que seja
 *   prefixo, senão o resto todo.
 * - "SBOCK &&AALM" → programa com lixo é trocado pelo programa mais usado dessa sigla.
 */
export function proporIdentificador(
  clientRaw: string,
  conhecidos: { sigla: string; programa: string; turma: string }[],
): PropostaIdentificador {
  const tokens = normalizeWhitespace(clientRaw).split(" ").filter(Boolean);
  const siglas = [...new Set(conhecidos.map((c) => c.sigla.toUpperCase()))].sort((a, b) => b.length - a.length);
  const programaMaisUsado = (sigla: string) => {
    const n = new Map<string, number>();
    for (const c of conhecidos) if (c.sigla.toUpperCase() === sigla) n.set(c.programa, (n.get(c.programa) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  };
  const programaValido = (p: string) => /^[A-Z0-9]+$/.test(p);

  let sigla = "";
  let programa = "";
  let turma = "";
  if (tokens.length === 1) {
    let base = tokens[0].toUpperCase();
    const t = base.match(/^(.+?)(T\d+)$/);
    if (t) [base, turma] = [t[1], t[2]];
    const conhecida = siglas.find((s) => base.startsWith(s));
    sigla = conhecida ?? base;
    const resto = conhecida ? base.slice(conhecida.length) : "";
    programa = resto && programaValido(resto) ? resto : programaMaisUsado(sigla);
  } else if (tokens.length >= 2) {
    sigla = tokens[0].toUpperCase();
    const p = tokens[1].toUpperCase();
    programa = programaValido(p) ? p : programaMaisUsado(sigla);
    turma = tokens.slice(2).join(" ");
  }
  return { sigla, programa, turma };
}

/** True quando falta alguma parte — entra na fila "por resolver" (nunca é descartada). */
export function isUnresolved(parsed: ParsedIdentifier): boolean {
  return !parsed.sigla || !parsed.programa || !parsed.turma;
}
