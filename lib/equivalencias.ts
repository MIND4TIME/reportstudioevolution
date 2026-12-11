// Perguntas equivalentes (ADR 0004) — puro, sem DB. A rota /api/report/data carrega
// report_metricas + report_question_equivalences e aplica isto às linhas antes de calcular.
//
// Regra: num relatório, uma métrica só se junta quando aparecem ≥2 textos diferentes dela (ex.:
// "TRAINER" do form EN e "FORMADOR" do form PT). Com um só texto nada muda — a pergunta, os
// rótulos e as edições gravadas ficam exatamente como antes.
// A pergunta juntada passa a chamar-se "≡chave" (estável, não depende do idioma): é a chave das
// médias, das colunas da tabela individual, das páginas de perguntas abertas e das edições.

import { curadoriaKey, type LabelMap } from "./report-curadoria";
import type { RespostaRow } from "./report";

export type Idioma = "pt" | "en";

export interface Metrica {
  chave: string;
  tipo: "numerica" | "aberta";
  rotulo_pt: string | null;
  rotulo_en: string | null;
  titulo_pt: string | null;
  titulo_en: string | null;
  sort_order: number | null;
}

export interface Equivalencia {
  question: string;
  chave: string;
  idioma: Idioma;
}

const CANON = "≡";
export const perguntaCanonica = (chave: string) => `${CANON}${chave}`;
export const chaveCanonica = (q: string): string | null => (q.startsWith(CANON) ? q.slice(CANON.length) : null);

const limpo = (s: string | null | undefined) => s?.trim() || null;

export interface EquivalenciasAplicadas {
  /** Linhas com as perguntas juntadas já trocadas por "≡chave". */
  rows: RespostaRow[];
  /** Texto original → pergunta usada neste relatório (só muda se a métrica foi juntada). */
  mapear(question: string): string;
  /** Textos originais presentes por trás de uma pergunta do relatório ([q] se não foi juntada). */
  membrosDe(question: string): string[];
  /** Idioma da maioria das respostas juntadas — usado quando o relatório não tem idioma escolhido. */
  idiomaAuto: Idioma;
  /** Rótulo curto. idioma null = automático (comportamento de sempre para o que não foi juntado). */
  rotulo(question: string, idioma: Idioma | null, labels: LabelMap): string | null;
  /** Texto completo a mostrar (título da pergunta aberta, tooltip); null = o próprio texto. */
  titulo(question: string, idioma: Idioma | null): string | null;
  /** Para ordenarPorCuradoria: ordem da métrica, senão a menor ordem curada dos textos juntados. */
  labelMap(labels: LabelMap): LabelMap;
}

export function aplicarEquivalencias(rows: RespostaRow[], metricas: Metrica[], equivs: Equivalencia[]): EquivalenciasAplicadas {
  const metrica = new Map(metricas.map((m) => [m.chave, m]));
  const eqDe = new Map(equivs.map((e) => [curadoriaKey(e.question), e]));
  const eq = (q: string) => eqDe.get(curadoriaKey(q));

  // Textos de cada métrica presentes neste relatório (pela ordem de chegada) e nº de linhas.
  const presentes = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const e = eq(r.question);
    if (!e) continue;
    const m = presentes.get(e.chave) ?? new Map<string, number>();
    m.set(r.question, (m.get(r.question) ?? 0) + 1);
    presentes.set(e.chave, m);
  }
  const juntadas = new Set([...presentes].filter(([, qs]) => qs.size >= 2).map(([c]) => c));

  const mapear = (q: string) => {
    const e = eq(q);
    return e && juntadas.has(e.chave) ? perguntaCanonica(e.chave) : q;
  };

  let pt = 0;
  let en = 0;
  for (const c of juntadas)
    for (const [q, n] of presentes.get(c)!) {
      if (eq(q)!.idioma === "en") en += n;
      else pt += n;
    }
  const idiomaAuto: Idioma = en > pt ? "en" : "pt";

  const membrosDe = (q: string) => {
    const c = chaveCanonica(q);
    return c ? [...(presentes.get(c)?.keys() ?? [])] : [q];
  };
  /** Textos da métrica num idioma: primeiro os presentes, depois os outros conhecidos. */
  const textosEm = (chave: string, idioma: Idioma | null) => {
    const pres = [...(presentes.get(chave)?.keys() ?? [])];
    const todos = equivs.filter((e) => e.chave === chave).map((e) => e.question);
    return [...new Set([...pres, ...todos])].filter((q) => idioma === null || eq(q)?.idioma === idioma);
  };
  const outro = (i: Idioma): Idioma => (i === "pt" ? "en" : "pt");
  const rotuloCurado = (q: string, labels: LabelMap) => limpo(labels.get(q)?.label);
  const rotuloMetrica = (chave: string, idioma: Idioma, labels: LabelMap) => {
    const m = metrica.get(chave);
    const deTextos = (i: Idioma | null) => textosEm(chave, i).map((q) => rotuloCurado(q, labels)).find(Boolean) ?? null;
    return limpo(m?.[`rotulo_${idioma}`]) ?? deTextos(idioma) ?? limpo(m?.[`rotulo_${outro(idioma)}`]) ?? deTextos(null);
  };
  const tituloMetrica = (chave: string, idioma: Idioma) =>
    limpo(metrica.get(chave)?.[`titulo_${idioma}`]) ?? textosEm(chave, idioma)[0] ?? textosEm(chave, null)[0] ?? null;

  return {
    rows: rows.map((r) => {
      const q = mapear(r.question);
      return q === r.question ? r : { ...r, question: q };
    }),
    mapear,
    membrosDe,
    idiomaAuto,
    rotulo(q, idioma, labels) {
      const c = chaveCanonica(q);
      if (c) return rotuloMetrica(c, idioma ?? idiomaAuto, labels);
      const base = rotuloCurado(q, labels);
      const e = eq(q);
      // Idioma escolhido diferente do do texto → rótulo da métrica nesse idioma.
      if (idioma && e && e.idioma !== idioma) return rotuloMetrica(e.chave, idioma, labels) ?? base;
      return base;
    },
    titulo(q, idioma) {
      const c = chaveCanonica(q);
      if (c) return tituloMetrica(c, idioma ?? idiomaAuto);
      const e = eq(q);
      if (idioma && e && e.idioma !== idioma) return limpo(metrica.get(e.chave)?.[`titulo_${idioma}`]) ?? textosEm(e.chave, idioma)[0] ?? null;
      return null;
    },
    labelMap(labels) {
      return {
        get(q) {
          const c = chaveCanonica(q);
          if (!c) return labels.get(q);
          const ordens = membrosDe(q)
            .map((m) => labels.get(m)?.sortOrder)
            .filter((o): o is number => o != null);
          const sortOrder = metrica.get(c)?.sort_order ?? (ordens.length ? Math.min(...ordens) : null);
          return { label: rotuloMetrica(c, idiomaAuto, labels), sortOrder };
        },
      };
    },
  };
}
