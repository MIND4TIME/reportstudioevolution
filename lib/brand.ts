// Tokens de marca M4T — fonte única. Importar daqui, nunca hardcode solto de hex.

export const BRAND = {
  teal: "#00828C",       // primário Gen 1 — ação, acentos, chips selecionados
  tealGen2: "#359CA1",   // Gen 2 / Smart Working
  tealLight: "#118790",  // secundário / callouts
  tealFocus: "#3a9fa4",  // focus rings, toggles
  charcoal: "#393839",   // texto escuro
  charcoalAlt: "#4C4C4C",
  grey: "#808080",       // subtítulos, captions
} as const;

// Paleta de dados (charts/categorias). Teal primeiro, depois quentes/terrosos suaves.
export const CHART_COLORS = [
  "#00828C", "#e07856", "#a3785f", "#5b7fb5", "#9c6bb0", "#c9a13f", "#7fb56a",
] as const;

export const chartColor = (i: number) => CHART_COLORS[i % CHART_COLORS.length];

// Paleta do relatório de formação — herdada tal e qual do ReportStudio antigo
// (m4t-op `public/report/report.html`) para o output ficar igual. Só para o relatório.
export const REPORT = {
  teal: "#27828C", // títulos, cabeçalhos de tabela
  header: "#349CA1", // barra de cabeçalho das páginas
  headerPptx: "#3EA2AA", // barra de cabeçalho no PPTX
  barLow: "#EA3323", // média < 3
  barMid: "#27828C", // 3 ≤ média < 4
  barHigh: "#4CC9C4", // média ≥ 4 (e 5.0 no horizontal)
  barEvalH: "#2D9DA1", // evaluation horizontal, média < 5
  barEvalV: "#6A99D0", // evaluation vertical (cor uniforme)
  heroBg: "#0F2A2E",
} as const;

/** Cores que o seletor de cor por barra oferece (as mesmas três do antigo). */
export const REPORT_PICKER = [REPORT.barLow, REPORT.barMid, REPORT.barHigh] as const;
