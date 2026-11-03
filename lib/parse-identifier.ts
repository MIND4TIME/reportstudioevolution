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

/** True quando falta alguma parte — entra na fila "por resolver" (nunca é descartada). */
export function isUnresolved(parsed: ParsedIdentifier): boolean {
  return !parsed.sigla || !parsed.programa || !parsed.turma;
}
