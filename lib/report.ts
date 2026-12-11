// Cálculos do relatório — mesmo conteúdo que o m4t-op produz hoje (Q2 do mapa), sem replicar
// os bugs de cálculo do io-map (sort_order ineficaz, respostas vazias descartadas em silêncio):
// isso é matéria de equivalência histórica (ticket 07), não requisito para o código novo.

const MESES_PT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export interface Periodo {
  label: string; // "mai.26"
  sortKey: number; // ano*100+mes, para ordenar cronologicamente
}

/** Extrai o período (mês.AA) do texto da turma (ex.: "T1 mai.26" → "mai.26"); cai para
 * submitted_at quando a turma não traz sufixo de data reconhecível. */
export function periodoFrom(turma: string | null, submittedAt: string | null): Periodo | null {
  const re = new RegExp(`\\b(${MESES_PT.join("|")})\\.?\\s*(\\d{2,4})\\b`, "i");
  if (turma) {
    const m = turma.match(re);
    if (m) {
      const mesIdx = MESES_PT.indexOf(m[1].toLowerCase());
      const ano = m[2].length === 4 ? parseInt(m[2], 10) : 2000 + parseInt(m[2], 10);
      return { label: `${MESES_PT[mesIdx]}.${String(ano).slice(-2)}`, sortKey: ano * 100 + mesIdx + 1 };
    }
  }
  if (submittedAt) {
    const d = new Date(submittedAt);
    if (!Number.isNaN(d.getTime())) {
      const ano = d.getFullYear();
      const mesIdx = d.getMonth();
      return { label: `${MESES_PT[mesIdx]}.${String(ano).slice(-2)}`, sortKey: ano * 100 + mesIdx + 1 };
    }
  }
  return null;
}

export interface RespostaRow {
  submissionId: string | null;
  respondentId: string | null;
  /** Para identificar submissões sem submission_id (ver idSubmissao). */
  submittedAt?: string | null;
  turma: string | null;
  section: string | null;
  question: string;
  answerValue: number | null;
  answerText: string | null;
}

export interface QuestionAverage {
  question: string;
  media: number; // 1 decimal
  n: number;
  oculta?: boolean; // escondida nas Definições do programa (fora dos gráficos por defeito)
}

/** Média aritmética por pergunta, 1 decimal — mesma fórmula do m4t-op (output-inventory §3). */
export function computeAverages(rows: RespostaRow[]): QuestionAverage[] {
  const byQuestion = new Map<string, number[]>();
  const order: string[] = [];
  for (const r of rows) {
    if (r.answerValue === null || !Number.isFinite(r.answerValue)) continue;
    if (!byQuestion.has(r.question)) {
      byQuestion.set(r.question, []);
      order.push(r.question);
    }
    byQuestion.get(r.question)!.push(r.answerValue);
  }
  return order.map((question) => {
    const values = byQuestion.get(question)!;
    const media = values.reduce((a, b) => a + b, 0) / values.length;
    return { question, media: Math.round(media * 10) / 10, n: values.length };
  });
}

/** Identificador da submissão de cada linha. Normalmente o submission_id. Há linhas do Tally sem
 * ele (467 em relatórios, dez 2026) mas com respondent_id:
 *  • se outra linha do mesmo respondente, enviada à mesma hora, tem submission_id, é a mesma
 *    submissão (são respostas que lhe faltavam — nome, perguntas abertas) → usa esse;
 *  • senão, respondent_id + hora de envio (o mesmo respondente pode ter mais de um envio).
 * Sem nenhum dos dois → null (fica de fora, como antes; a 11 dez 2026 não há nenhuma). */
export function idSubmissao(rows: RespostaRow[]): (r: RespostaRow) => string | null {
  const envio = (r: RespostaRow) => `${r.respondentId}|${r.submittedAt ?? ""}`;
  const irmas = new Map<string, string>();
  for (const r of rows) if (r.submissionId && r.respondentId && !irmas.has(envio(r))) irmas.set(envio(r), r.submissionId);
  return (r) => r.submissionId ?? (r.respondentId ? (irmas.get(envio(r)) ?? `respondent:${envio(r)}`) : null);
}

/** Nº de respostas = submissões distintas (submission_id, ou o fallback de idSubmissao), igual ao m4t-op. */
export function countSubmissions(rows: RespostaRow[]): number {
  const id = idSubmissao(rows);
  return new Set(rows.map(id).filter((x): x is string => Boolean(x))).size;
}

export function groupByTurma<T extends { turma: string | null }>(rows: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const key = r.turma ?? "";
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(r);
  }
  return map;
}

const NOME_QUESTION_RE = /\b(nome|name)\b/i;

export interface Participante {
  submissionId: string;
  nome: string;
  /** Sem nome nas respostas: nome = "Participante N" (o relatório em EN mostra "Participant N"). */
  semNome?: boolean;
  respostas: { question: string; value: number }[];
  media: number | null;
}

/** Tabela de avaliações individuais — 1 linha por submissão, nome extraído por matching de
 * pergunta ("nome"/"name"), média das respostas numéricas dessa pessoa (output-inventory §3). */
export function buildParticipantTable(rows: RespostaRow[]): Participante[] {
  const id = idSubmissao(rows);
  const bySubmission = new Map<string, RespostaRow[]>();
  for (const r of rows) {
    const sub = id(r);
    if (!sub) continue;
    if (!bySubmission.has(sub)) bySubmission.set(sub, []);
    bySubmission.get(sub)!.push(r);
  }

  let n = 0;
  const participantes: Participante[] = [];
  for (const [submissionId, subRows] of bySubmission) {
    n += 1;
    // Há forms com "00. Nome" (nome completo) e também "Primeiro nome"/"Último nome" — a pergunta
    // numerada ganha; antes a escolha dependia da ordem física das linhas.
    const comNome = subRows.filter((r) => NOME_QUESTION_RE.test(r.question) && r.answerText?.trim());
    const nomeRow = comNome.find((r) => /^\s*\d+\.\s/.test(r.question)) ?? comNome[0];
    const nome = nomeRow?.answerText?.trim() || `Participante ${n}`;
    const respostas = subRows
      .filter((r) => r.answerValue !== null && Number.isFinite(r.answerValue))
      .map((r) => ({ question: r.question, value: r.answerValue as number }));
    const media = respostas.length > 0 ? Math.round((respostas.reduce((a, b) => a + b.value, 0) / respostas.length) * 10) / 10 : null;
    participantes.push({ submissionId, nome, ...(nomeRow?.answerText?.trim() ? {} : { semNome: true }), respostas, media });
  }
  return participantes;
}

/** Média global da tabela = média das médias dos participantes (não média de todas as
 * respostas) — regra explícita do output-inventory §3. */
export function mediaDasMedias(participantes: Participante[]): number | null {
  const medias = participantes.map((p) => p.media).filter((m): m is number => m !== null);
  if (medias.length === 0) return null;
  return Math.round((medias.reduce((a, b) => a + b, 0) / medias.length) * 10) / 10;
}

/** Perguntas de texto (abertas) — exclui respostas vazias/só espaço (limpeza deliberada,
 * não é replicar o bug 2 do io-map, é só não mostrar páginas em branco). */
export function collectTextAnswers(rows: RespostaRow[]): { question: string; answers: string[] }[] {
  const byQuestion = new Map<string, string[]>();
  const order: string[] = [];
  for (const r of rows) {
    const text = r.answerText?.trim();
    if (!text || r.answerValue !== null) continue;
    if (NOME_QUESTION_RE.test(r.question)) continue; // nome já aparece na tabela de participantes
    if (/^\s*submission id\s*$/i.test(r.question)) continue; // metadado do Tally, não é resposta
    if (!byQuestion.has(r.question)) {
      byQuestion.set(r.question, []);
      order.push(r.question);
    }
    byQuestion.get(r.question)!.push(text);
  }
  return order.map((question) => ({ question, answers: byQuestion.get(question)! }));
}
