// Curadoria do relatório (tabelas report_* na base própria — ticket 04, decisão 2).
// Puro: sem DB. A rota /api/report/data carrega as tabelas e aplica isto aos dados.

/** Chave de comparação de perguntas: o Tally tem variantes do mesmo texto (aspas retas/curvas,
 * "&gt;", espaços duplos, " *" de obrigatória, acentos). O antigo comparava texto exato e
 * perdia variantes; aqui compara-se normalizado. */
export function curadoriaKey(question: string): string {
  return question
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/["“”'‘’«»]/g, "")
    .replace(/\*\s*$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export interface ProgramConfig {
  programa: string;
  titulo: string | null;
  subtitulo: string | null;
  subtitle_en: string | null;
  locked: boolean;
  skip_assessment_charts: boolean;
  idioma?: "pt" | "en" | null;
}

export interface QuestionLabel {
  question: string;
  label: string | null;
  sort_order: number | null;
}

export interface TextQuestion {
  tipo: "assessment" | "evaluation";
  programa: string | null;
  question: string;
}

export interface LabelMap {
  get(question: string): { label: string | null; sortOrder: number | null } | undefined;
}

export function buildLabelMap(labels: QuestionLabel[]): LabelMap {
  const m = new Map<string, { label: string | null; sortOrder: number | null }>();
  for (const l of labels) {
    const label = l.label?.trim() || null;
    m.set(curadoriaKey(l.question), { label, sortOrder: l.sort_order });
  }
  return { get: (q) => m.get(curadoriaKey(q)) };
}

/** Ordena por sort_order curado; sem ordem vão para o fim, mantendo a ordem de chegada. */
export function ordenarPorCuradoria<T>(items: T[], question: (t: T) => string, labels: LabelMap): T[] {
  return items
    .map((it, i) => ({ it, i, o: labels.get(question(it))?.sortOrder ?? Number.POSITIVE_INFINITY }))
    .sort((a, b) => a.o - b.o || a.i - b.i)
    .map((x) => x.it);
}

/** Perguntas abertas escolhidas: assessment = as do programa; avaliação = as gerais (programa null),
 * iguais para todos os programas. */
export function textQuestionKeys(tqs: TextQuestion[], tipo: "assessment" | "evaluation", programa: string): Set<string> {
  return new Set(
    tqs.filter((t) => t.tipo === tipo && (tipo === "evaluation" ? t.programa === null : t.programa === programa)).map((t) => curadoriaKey(t.question)),
  );
}
