// Edições do relatório (ADR 0002) — o que se grava em report_edits.edits.
// Textos: cada elemento editável tem data-edit-key (estável: pageId + campo) e data-edit-default
// (o valor gerado dos dados). Só se grava o que difere do default — se os dados mudarem, o que
// não foi editado acompanha os dados novos.

import type { Orientacao, Secao } from "./report-deck";
import type { Idioma } from "./equivalencias";

export interface ChartCfg {
  orientacao: Orientacao;
  barWidth: number;
  excluidas: string[];
  cores: Record<string, string>; // question → cor escolhida à mão
}

export type TextoEditado = string | string[]; // string = campo; string[] = lista de respostas

export interface ReportEdits {
  textos: Record<string, TextoEditado>;
  apagadas: string[];
  resumos: string[];
  charts: Record<string, ChartCfg>;
  rotulos: Record<Secao, Record<string, string>>;
  /** Perguntas abertas fora da curadoria mostradas, como exceção, neste relatório ("secção|pergunta"). */
  extras: string[];
  /** Perguntas abertas que as Definições mostram mas que este relatório tira ("secção|pergunta"). */
  retiradas: string[];
  /** Idioma escolhido neste relatório (null/ausente = o do programa, senão automático). */
  idioma?: Idioma | null;
}

export const EDITS_VAZIAS: ReportEdits = { textos: {}, apagadas: [], resumos: [], charts: {}, rotulos: { assessment: {}, evaluation: {} }, extras: [], retiradas: [] };

/** Normaliza o que vem da base (versões antigas podem não ter todos os campos). */
export function normalizarEdits(raw: unknown): ReportEdits {
  const e = (raw ?? {}) as Partial<ReportEdits>;
  return {
    textos: e.textos ?? {},
    apagadas: e.apagadas ?? [],
    resumos: e.resumos ?? [],
    charts: e.charts ?? {},
    rotulos: { assessment: e.rotulos?.assessment ?? {}, evaluation: e.rotulos?.evaluation ?? {} },
    extras: e.extras ?? [],
    retiradas: e.retiradas ?? [],
    idioma: e.idioma ?? null,
  };
}

/** Assinatura estável das edições (chaves ordenadas — o jsonb do Postgres reordena chaves), para
 * saber se há alterações desde a última versão gravada. */
export function assinaturaEdits(e: ReportEdits): string {
  const ordenar = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(ordenar)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, ordenar((v as Record<string, unknown>)[k])]))
        : v;
  return JSON.stringify(ordenar({ ...e, idioma: e.idioma ?? null, apagadas: [...e.apagadas].sort(), resumos: [...e.resumos].sort(), extras: [...(e.extras ?? [])].sort(), retiradas: [...(e.retiradas ?? [])].sort() }));
}

export function scopeKey(sigla: string, programa: string, turmas: string[]): string {
  return `${sigla}|${programa}|${[...turmas].sort().join(",")}`;
}

// textContent, não innerText: o innerText aplica o CSS (text-transform: uppercase nos cabeçalhos)
// e faria qualquer cabeçalho parecer editado.
function valorDoElemento(el: HTMLElement): TextoEditado {
  if (el.tagName === "UL") return normalizar(Array.from(el.querySelectorAll(":scope > li")).map((li) => li.textContent ?? ""));
  return normalizar(el.textContent ?? "");
}

function normalizar(v: TextoEditado): TextoEditado {
  return Array.isArray(v) ? v.map((s) => s.trim()).filter(Boolean) : v.trim();
}

function iguais(a: TextoEditado, b: TextoEditado): boolean {
  return JSON.stringify(normalizar(a)) === JSON.stringify(normalizar(b));
}

/** Lê do DOM do deck os textos que diferem do gerado. */
export function recolherTextos(deck: HTMLElement): Record<string, TextoEditado> {
  const out: Record<string, TextoEditado> = {};
  for (const el of Array.from(deck.querySelectorAll<HTMLElement>("[data-edit-key]"))) {
    const key = el.dataset.editKey!;
    const valor = valorDoElemento(el);
    const def = JSON.parse(el.dataset.editDefault ?? '""') as TextoEditado;
    if (!iguais(valor, def)) out[key] = valor;
  }
  return out;
}
