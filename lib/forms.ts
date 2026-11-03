// Classificação dos formulários do Tally a partir do nome — sem isto as respostas entravam sem
// secção (nem assessment nem avaliação) e não apareciam no relatório.
// "avaliação"/"evaluation" → avaliação; o resto (assessment, templates P365…) → assessment.
// Uma classificação feita à mão em rse_forms.tipo ganha sempre a esta.

export type TipoForm = "assessment" | "evaluation";

export function inferirTipoForm(nome: string | null | undefined): TipoForm {
  return /avalia|evaluation/i.test(nome ?? "") ? "evaluation" : "assessment";
}

export function inferirLingua(nome: string | null | undefined): "pt" | "en" | null {
  const n = (nome ?? "").toUpperCase();
  if (n.includes("[EN]")) return "en";
  if (n.includes("[PT]")) return "pt";
  return null;
}

/** Formulários de avaliação padrão (os restantes de avaliação são exceções/versões). */
export function eFormPadraoAvaliacao(nome: string | null | undefined): boolean {
  return /^\s*TR\s+(avalia[çc][ãa]o|evaluation)\s*\[(PT|EN)\]\s*$/i.test(nome ?? "");
}
