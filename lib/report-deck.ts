// Helpers puros do deck do relatório (páginas 16:9, paridade com o report.html do m4t-op).
// Sem React nem DOM — testável à parte.

import { REPORT } from "./brand";
import { periodoFrom, type Participante } from "./report";
import type { Idioma } from "./equivalencias";

export type Secao = "assessment" | "evaluation";

export const SECAO_HEADER: Record<Secao, string> = { assessment: "Assessment", evaluation: "Avaliação" };
export const SECAO_CAPA: Record<Secao, string> = { assessment: "TRAINING ASSESSMENT", evaluation: "TRAINING EVALUATION" };
export const SECAO_BG: Record<Secao, string> = { assessment: "/report/assessment-bg.png", evaluation: "/report/evaluation-bg.png" };

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Textos fixos do deck por idioma do relatório (ADR 0004). As respostas dos formandos não se
 * traduzem; os rótulos/títulos das perguntas vêm das equivalências (report_metricas). */
export const TEXTOS_DECK = {
  pt: {
    secao: { assessment: "Assessment", evaluation: "Avaliação" } as Record<Secao, string>,
    respostas: "NÚMERO DE RESPOSTAS",
    individuais: "Avaliações Individuais",
    participante: "Participante",
    media: "Média",
    mediaTurma: "Média da turma",
    resumo: "RESUMO",
    scope: "Scope Temporal",
    trainers: "Trainers",
    porConfirmar: "por confirmar",
    meses: MESES,
  },
  en: {
    secao: { assessment: "Assessment", evaluation: "Evaluation" } as Record<Secao, string>,
    respostas: "NUMBER OF RESPONSES",
    individuais: "Individual Evaluations",
    participante: "Participant",
    media: "Average",
    mediaTurma: "Class average",
    resumo: "SUMMARY",
    scope: "Time Scope",
    trainers: "Trainers",
    porConfirmar: "to be confirmed",
    meses: MONTHS,
  },
} satisfies Record<Idioma, unknown>;

export interface TurmaInfoLite {
  turma: string;
  formador: string | null;
  sessaoInicio: string | null;
  sessaoFim: string | null;
}

interface AnoMes {
  ano: number;
  mes: number; // 0-11
}

function anoMes(iso: string | null): AnoMes | null {
  if (!iso) return null;
  const m = iso.match(/^(\d{4})-(\d{2})/);
  return m ? { ano: +m[1], mes: +m[2] - 1 } : null;
}

const key = (a: AnoMes) => a.ano * 12 + a.mes;

/** Início/fim do scope: datas de sessão (turma_info/override) e, se faltarem, o mês do nome da turma. */
export function scopeRange(turmas: TurmaInfoLite[]): { inicio: AnoMes; fim: AnoMes } | null {
  const pontos: AnoMes[] = [];
  for (const t of turmas) {
    const i = anoMes(t.sessaoInicio);
    const f = anoMes(t.sessaoFim);
    if (i) pontos.push(i);
    if (f) pontos.push(f);
    if (!i && !f) {
      const p = periodoFrom(t.turma, null);
      if (p) pontos.push({ ano: Math.floor(p.sortKey / 100), mes: (p.sortKey % 100) - 1 });
    }
  }
  if (pontos.length === 0) return null;
  pontos.sort((a, b) => key(a) - key(b));
  return { inicio: pontos[0], fim: pontos[pontos.length - 1] };
}

/** "maio – junho 2026" (formato do antigo); mesmo mês → "maio 2026"; anos diferentes → ambos. */
export function scopeTemporal(turmas: TurmaInfoLite[], idioma: Idioma = "pt"): string {
  const r = scopeRange(turmas);
  if (!r) return "";
  const MESES = TEXTOS_DECK[idioma].meses;
  const { inicio: i, fim: f } = r;
  if (key(i) === key(f)) return `${MESES[f.mes]} ${f.ano}`;
  if (i.ano !== f.ano) return `${MESES[i.mes]} ${i.ano} – ${MESES[f.mes]} ${f.ano}`;
  return `${MESES[i.mes]} – ${MESES[f.mes]} ${f.ano}`;
}

/** Formadores distintos, pela ordem das turmas. Nunca esconde: sem formador → "por confirmar". */
export function trainers(turmas: TurmaInfoLite[], idioma: Idioma = "pt"): string {
  const nomes = [...new Set(turmas.map((t) => t.formador?.trim()).filter((n): n is string => Boolean(n)))];
  return nomes.length > 0 ? nomes.join(", ") : TEXTOS_DECK[idioma].porConfirmar;
}

/** "MIND4TIME Training Report maio.26.pptx" — mesmo padrão do antigo, mês do fim do scope. */
export function nomeFicheiro(turmas: TurmaInfoLite[], ext: "pdf" | "pptx"): string {
  const r = scopeRange(turmas);
  const sufixo = r ? `${MESES[r.fim.mes]}.${String(r.fim.ano).slice(-2)}` : "sem-data";
  return `MIND4TIME Training Report ${sufixo}.${ext}`;
}

/** Relatório combinado: "MIND4TIME Training Report CTW combinado novembro.26.pdf" — mês do fim do
 * scope de todas as turmas de todos os programas. */
export function nomeFicheiroCombinado(sigla: string, turmas: TurmaInfoLite[], ext: "pdf" | "pptx"): string {
  return nomeFicheiro(turmas, ext).replace("Training Report ", `Training Report ${sigla} combinado `);
}

/** Cabeçalho curto da coluna da tabela individual: rótulo curado, senão o número da pergunta
 * ("01. Organização…" → "01"), senão os primeiros 12 caracteres — como o antigo. */
export function shortEvalHeader(question: string, label?: string): string {
  if (label?.trim()) return label.trim();
  const m = question.match(/^\s*(\d+)/);
  if (m) return m[1].padStart(2, "0");
  return question.slice(0, 12);
}

/** Ordem das colunas da tabela individual = ordem de chegada das perguntas numéricas. */
export function participantColumns(participantes: Participante[]): string[] {
  const vistas = new Set<string>();
  const ordem: string[] = [];
  for (const p of participantes) {
    for (const r of p.respostas) {
      if (!vistas.has(r.question)) {
        vistas.add(r.question);
        ordem.push(r.question);
      }
    }
  }
  return ordem;
}

export function mediaColuna(participantes: Participante[], question: string): number | null {
  const vals = participantes
    .map((p) => p.respostas.find((r) => r.question === question)?.value)
    .filter((v): v is number => v !== undefined && Number.isFinite(v));
  if (vals.length === 0) return null;
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
}

export type Orientacao = "vertical" | "horizontal";

/** Cor por defeito de uma barra (antes de escolha manual) — limiares do antigo. */
export function corBarra(media: number, secao: Secao, orientacao: Orientacao): string {
  if (orientacao === "horizontal") return media >= 5 ? REPORT.barHigh : REPORT.barEvalH;
  if (secao === "evaluation") return REPORT.barEvalV;
  if (media < 3) return REPORT.barLow;
  if (media < 4) return REPORT.barMid;
  return REPORT.barHigh;
}

/** Chave estável de rótulo para o mapa de cores (sem acentos, maiúsculas) — como o antigo. */
export function normalizeLabel(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
}
