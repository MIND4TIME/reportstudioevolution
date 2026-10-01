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
