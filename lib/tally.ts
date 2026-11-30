// Cliente Tally REST — pull agendado (ticket 08). Sem webhook, sem Sheets: descobre forms
// novos sozinho (GET /forms), sem filtro de workspace (decisão 2 do 08 — traz tudo).
// Limite Tally: 100 req/min.

const TALLY_BASE = "https://api.tally.so";
const PAGE_LIMIT = 100;

export interface TallyForm {
  id: string;
  name: string;
  workspaceId: string;
  numberOfSubmissions: number;
}

export interface TallyQuestion {
  id: string;
  type: string; // "HIDDEN_FIELDS" | "INPUT_TEXT" | "TEXTAREA" | "LINEAR_SCALE" | "RATING" | "NUMBER" | "MATRIX" | ...
  title: string | null;
  /** MATRIX: uma entrada por linha, com o título "Pergunta [linha]" (como nas Sheets). */
  fields?: { uuid: string; title: string | null }[];
}

export interface TallyResponseItem {
  questionId: string;
  answer: unknown;
}

export interface TallySubmissionItem {
  id: string;
  respondentId: string;
  submittedAt: string;
  responses: TallyResponseItem[];
}

export interface TallyFormSubmissions {
  questions: TallyQuestion[];
  submissions: TallySubmissionItem[];
}

/** GET à API do Tally. Em 429 (limite de pedidos) espera e tenta de novo — Retry-After se vier,
 * senão 2s, 4s, 8s, 16s — para a leitura diária não falhar por um limite momentâneo. */
async function tallyFetch(path: string) {
  const apiKey = process.env.TALLY_API_KEY;
  if (!apiKey) throw new Error("TALLY_API_KEY não configurado");
  for (let tentativa = 0; ; tentativa++) {
    const res = await fetch(`${TALLY_BASE}${path}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: "no-store",
    });
    if (res.status === 429 && tentativa < 4) {
      const retry = Number(res.headers.get("retry-after"));
      await new Promise((r) => setTimeout(r, (Number.isFinite(retry) && retry > 0 ? retry : 2 ** (tentativa + 1)) * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`Tally ${path} → HTTP ${res.status}`);
    return res.json();
  }
}

/** Todos os forms da conta, sem filtro de workspace (decisão 2 do ticket 08). */
export async function listAllForms(): Promise<TallyForm[]> {
  const forms: TallyForm[] = [];
  let page = 1;
  for (;;) {
    const data = await tallyFetch(`/forms?limit=${PAGE_LIMIT}&page=${page}`);
    forms.push(...(data.items ?? []));
    if (!data.hasMore) break;
    page += 1;
  }
  return forms;
}

/** Todas as submissões de um form, paginado até hasMore=false. */
export async function fetchFormSubmissions(formId: string): Promise<TallyFormSubmissions> {
  let page = 1;
  let questions: TallyQuestion[] = [];
  const submissions: TallySubmissionItem[] = [];
  for (;;) {
    const body = await tallyFetch(`/forms/${formId}/submissions?limit=${PAGE_LIMIT}&page=${page}`);
    if (page === 1) questions = body.questions ?? [];
    submissions.push(...(body.submissions ?? []));
    if (!body.hasMore) break;
    page += 1;
  }
  return { questions, submissions };
}

const NUMERIC_TYPES = new Set(["RATING", "LINEAR_SCALE", "NUMBER"]);
const TEXT_TYPES = new Set(["INPUT_TEXT", "TEXTAREA"]);
/** Escolhas (lista de opções ou uma opção) → texto "a; b". */
const CHOICE_TYPES = new Set(["CHECKBOXES", "MULTIPLE_CHOICE", "DROPDOWN", "MULTI_SELECT", "RANKING"]);
/** Não se guardam de propósito (dados pessoais / ficheiros) — não contam como perdidos. */
const IGNORADOS_DE_PROPOSITO = new Set(["INPUT_EMAIL", "INPUT_PHONE_NUMBER", "FILE_UPLOAD", "SIGNATURE", "PAYMENT"]);

const comoNumero = (v: unknown): number | null => {
  const s = Array.isArray(v) ? v[0] : v;
  if (s === null || s === undefined || s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const comoTexto = (v: unknown): string | null => {
  const partes = (Array.isArray(v) ? v : [v]).filter((x) => x !== null && x !== undefined && String(x).trim() !== "").map((x) => String(x).trim());
  return partes.length ? partes.join("; ") : null;
};

export interface ExtractedAnswer {
  questionId: string;
  question: string;
  answerValue: number | null;
  answerText: string | null;
}

export interface ExtractedSubmission {
  submissionId: string;
  respondentId: string;
  submittedAt: string;
  clientRaw: string | null;
  answers: ExtractedAnswer[];
  /** Respostas preenchidas de tipos que não são lidos (ex.: MATRIX, escolha múltipla, email) —
   * contadas para a verificação Tally → ReportStudio as mostrar em vez de as perder em silêncio. */
  ignoradas: { tipo: string; pergunta: string }[];
}

/** Junta submissions + questions num formato plano — 1 pergunta respondida por linha,
 * como o public.survey_responses de produção, mas guardando questionId (evita o bug do
 * io-map §11: duas perguntas com o mesmo título a colidir e a 2ª ser descartada). */
export function extractSubmissions(form: TallyFormSubmissions): ExtractedSubmission[] {
  const questionById = new Map(form.questions.map((q) => [q.id, q]));
  return form.submissions.map((sub) => {
    let clientRaw: string | null = null;
    const answers: ExtractedAnswer[] = [];
    const ignoradas: { tipo: string; pergunta: string }[] = [];
    for (const r of sub.responses) {
      const question = questionById.get(r.questionId);
      if (!question) continue;
      if (question.type === "HIDDEN_FIELDS") {
        const val = r.answer as { client?: string } | null;
        if (val && typeof val === "object" && "client" in val) clientRaw = val.client ?? null;
        continue;
      }
      if (!question.title) continue;
      if (NUMERIC_TYPES.has(question.type)) {
        const n = Number(r.answer);
        if (Number.isFinite(n)) {
          answers.push({ questionId: r.questionId, question: question.title, answerValue: n, answerText: null });
        }
      } else if (TEXT_TYPES.has(question.type) && typeof r.answer === "string") {
        answers.push({ questionId: r.questionId, question: question.title, answerValue: null, answerText: r.answer });
      } else if (question.type === "MATRIX" && r.answer && typeof r.answer === "object" && !Array.isArray(r.answer)) {
        // Uma linha da grelha = uma pergunta ("Pergunta [linha]"), numérica se o valor for número.
        const porLinha = r.answer as Record<string, unknown>;
        for (const f of question.fields ?? []) {
          if (!(f.uuid in porLinha)) continue;
          const titulo = f.title ?? `${question.title} [${f.uuid}]`;
          const n = comoNumero(porLinha[f.uuid]);
          const t = n === null ? comoTexto(porLinha[f.uuid]) : null;
          if (n !== null || t) answers.push({ questionId: `${r.questionId}:${f.uuid}`, question: titulo, answerValue: n, answerText: t });
        }
      } else if (CHOICE_TYPES.has(question.type)) {
        const t = comoTexto(r.answer);
        if (t) answers.push({ questionId: r.questionId, question: question.title, answerValue: null, answerText: t });
      } else if (IGNORADOS_DE_PROPOSITO.has(question.type)) {
        // de propósito: não se guarda
      } else if (r.answer != null && r.answer !== "" && !(Array.isArray(r.answer) && r.answer.length === 0)) {
        ignoradas.push({ tipo: question.type, pergunta: question.title });
      }
    }
    return { submissionId: sub.id, respondentId: sub.respondentId, submittedAt: sub.submittedAt, clientRaw, answers, ignoradas };
  });
}
