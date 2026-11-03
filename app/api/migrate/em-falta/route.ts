import { NextRequest, NextResponse } from "next/server";
import { db, upsertResponses, aplicarAtribuicoes, type ResponseRow } from "@/lib/db";
import { listAllForms, fetchFormSubmissions, extractSubmissions } from "@/lib/tally";
import { parseIdentifier, isUnresolved } from "@/lib/parse-identifier";
import { inferirTipoForm, inferirLingua } from "@/lib/forms";

// Recuperação ÚNICA (3 nov 2026): submissões do Tally ANTERIORES ao corte que nunca chegaram
// à base — nem a migração do histórico (a produção também não as tinha) nem o pull diário
// (só lê depois do corte) as trouxeram; só existiam nas Google Sheets pequenas.
// Recebe a lista exata de Submission IDs provados em falta (comparação com as Sheets) e o
// client que a Sheet lhes deu. Salta o que já existir (mesmo submission_id, ou mesmo
// respondente à mesma hora — o histórico migrado guarda outro id). Se o ?client= do Tally vier
// vazio/ilegível, usa o client da Sheet e regista-o em rse_atribuicoes (origem 'sheet').
// Dry-run por omissão; grava com ?commit=1. Fechado em produção.
// POST { ids: { [submissionId]: clientDaSheet } }

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "só em local" }, { status: 410 });
  const commit = req.nextUrl.searchParams.get("commit") === "1";
  const body = (await req.json().catch(() => null)) as { ids?: Record<string, string> } | null;
  const pedidos = new Map(Object.entries(body?.ids ?? {}));
  if (pedidos.size === 0) return NextResponse.json({ error: "ids vazio" }, { status: 400 });

  const encontrados: { id: string; form: string; quando: string; client: string; via: "tally" | "sheet" | "por resolver"; perguntas: number }[] = [];
  const jaExistiam: string[] = [];
  const erros: string[] = [];
  const linhas: ResponseRow[] = [];
  const atribuir: { chave: string; sigla: string; programa: string; turma: string; client_raw: string }[] = [];

  const forms = await listAllForms();
  const conhecidos = new Map(
    ((await db()`select tally_form_id, tipo, lingua from rse_forms`) as { tally_form_id: string; tipo: string | null; lingua: string | null }[]).map((f) => [f.tally_form_id, f]),
  );

  for (const form of forms) {
    if (encontrados.length + jaExistiam.length === pedidos.size) break;
    try {
      const subs = extractSubmissions(await fetchFormSubmissions(form.id)).filter((s) => pedidos.has(s.submissionId));
      for (const sub of subs) {
        const [existe] = (await db()`
          select 1 from rse_responses
          where submission_id = ${sub.submissionId}
             or (respondent_id = ${sub.respondentId} and abs(extract(epoch from submitted_at - ${sub.submittedAt}::timestamptz)) < 120)
          limit 1`) as unknown[];
        if (existe) {
          jaExistiam.push(sub.submissionId);
          continue;
        }
        const k = conhecidos.get(form.id);
        const tipo = k?.tipo ?? inferirTipoForm(form.name);
        const lingua = k?.lingua ?? inferirLingua(form.name);
        let p = parseIdentifier(sub.clientRaw);
        let via: "tally" | "sheet" | "por resolver" = "tally";
        const daSheet = pedidos.get(sub.submissionId) ?? "";
        // A Sheet ganha quando tem um client válido e diferente: era lá que se corrigia à mão
        // (turma trocada, "T5%7jul. 26" estragado, ?client= vazio) e é o que o relatório antigo mostra.
        const ps = parseIdentifier(daSheet);
        const igual = (a: typeof p, b: typeof p) => `${a.sigla} ${a.programa} ${a.turma}`.toUpperCase() === `${b.sigla} ${b.programa} ${b.turma}`.toUpperCase();
        if (!isUnresolved(ps) && (isUnresolved(p) || !igual(p, ps))) {
          p = ps;
          via = "sheet";
          atribuir.push({ chave: sub.submissionId, sigla: ps.sigla!, programa: ps.programa!, turma: ps.turma!, client_raw: sub.clientRaw ?? "" });
        } else if (isUnresolved(p)) via = "por resolver";
        encontrados.push({ id: sub.submissionId, form: form.name, quando: sub.submittedAt, client: `${p.sigla ?? "?"} ${p.programa ?? "?"} ${p.turma ?? "?"}`, via, perguntas: sub.answers.length });
        if (commit) {
          await db()`
            insert into rse_forms (tally_form_id, name, workspace_id, tipo, lingua, last_synced_at)
            values (${form.id}, ${form.name}, ${form.workspaceId}, ${tipo}, ${lingua}, now())
            on conflict (tally_form_id) do nothing`;
        }
        for (const a of sub.answers) {
          linhas.push({
            tally_form_id: form.id,
            submission_id: sub.submissionId,
            respondent_id: sub.respondentId,
            submitted_at: sub.submittedAt,
            client_raw: sub.clientRaw,
            sigla: p.sigla,
            programa: p.programa,
            turma: p.turma,
            section: tipo,
            lang: lingua,
            question_id: a.questionId,
            question: a.question,
            answer_value: a.answerValue,
            answer_text: a.answerText,
            origem: "tally",
          });
        }
      }
    } catch (e: unknown) {
      erros.push(`${form.name}: ${(e as Error).message}`);
    }
  }

  if (commit) {
    for (const a of atribuir) {
      await db()`
        insert into rse_atribuicoes (chave, sigla, programa, turma, client_raw, origem)
        values (${a.chave}, ${a.sigla}, ${a.programa}, ${a.turma}, ${a.client_raw}, 'sheet')
        on conflict (chave) do nothing`;
    }
    for (let i = 0; i < linhas.length; i += 500) await upsertResponses(linhas.slice(i, i + 500));
    await aplicarAtribuicoes();
  }

  const achados = new Set([...encontrados.map((e) => e.id), ...jaExistiam]);
  return NextResponse.json({
    commit,
    pedidos: pedidos.size,
    recuperadas: encontrados.length,
    jaExistiam: jaExistiam.length,
    naoEncontradasNoTally: [...pedidos.keys()].filter((id) => !achados.has(id)),
    linhas: linhas.length,
    atribuicoesDaSheet: atribuir.length,
    encontrados,
    erros,
  });
}
