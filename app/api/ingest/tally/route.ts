import { NextRequest, NextResponse } from "next/server";
import { db, upsertResponses, espelharForm } from "@/lib/db";
import { listAllForms, fetchFormSubmissions, extractSubmissions } from "@/lib/tally";
import { parseIdentifier, isUnresolved } from "@/lib/parse-identifier";
import { COOKIE_SESSAO, tokenValido } from "@/lib/sessao";
import { chaveDaPorta } from "@/lib/passwords";
import { inferirTipoForm, inferirLingua } from "@/lib/forms";

// Pull agendado ao Tally (ticket 08) — cron diário, sem webhook, sem Sheets. Descobre forms
// sozinho (GET /forms, sem filtro de workspace) e grava respostas na base própria.
//
// "Pronto mas desligado" (decisão 5 do 08): sem RSE_INGEST_ENABLED=true, corre em dry-run —
// busca tudo, mostra o que faria, não grava. Fica assim até o 05 (migração do histórico)
// fechar a data de corte e a deduplicação (submitted_at acima do corte).
//
// Deduplicação (decisão 6 do 08): só processa submissões com submitted_at > cutoff
// (rse_meta.historico_cutoff, escrito pela migração do 05). Sem isto, o pull reescrevia as
// respostas já migradas com uma chave diferente (question_id real do Tally vs o texto da
// pergunta que o 05 usou) e duplicava-as em vez de as ignorar.
//
// Espelho 1:1 (23 nov 2026): depois de ler um form inteiro sem erro, retira o que o pull tinha
// gravado e o Tally já não devolve (submissão apagada, resposta removida numa edição) — ver
// espelharForm em lib/db.ts. Só mexe em origem 'tally_api'; histórico migrado e Sheets ficam.

function isEnabled() {
  return process.env.RSE_INGEST_ENABLED === "true";
}

// O pull a todos os forms pode demorar — dar margem à função na Vercel.
export const maxDuration = 300;

/** Quem pode correr o pull: o cron da Vercel (Authorization: Bearer CRON_SECRET) ou alguém com
 * sessão na app (botão "Ler o Tally agora" no /curadoria). Sem segredo nem password (dev
 * local), não bloqueia nada. */
async function isAuthorized(req: NextRequest): Promise<boolean> {
  const secret = process.env.CRON_SECRET ?? process.env.RSE_CRON_SECRET;
  if (secret && req.headers.get("authorization") === `Bearer ${secret}`) return true;
  // Mesma chave que o proxy: a password pode ter sido mudada na app (report_passwords) e o
  // cookie vem assinado com ela, não com a APP_PASSWORD da Vercel.
  const token = req.cookies.get(COOKIE_SESSAO)?.value;
  const password = await chaveDaPorta("app");
  if (password) return (await tokenValido(token, password)) || (await tokenValido(token, (await chaveDaPorta("app", true)) ?? ""));
  // Sem password: em local (next dev) aberto, como o resto da app; em produção fechado.
  return process.env.NODE_ENV !== "production";
}

export async function GET(req: NextRequest) {
  if (!(await isAuthorized(req))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const dryRun = !isEnabled();
  const summary = {
    dryRun,
    cutoff: null as string | null,
    formsProcessed: 0,
    submissionsFetched: 0,
    submissionsAposCorte: 0,
    rowsWritten: 0,
    rowsPendentesPorResolver: 0,
    submissoesRemovidas: [] as { form: string; submissionId: string }[],
    linhasRemovidas: 0,
    avisosEspelho: [] as string[],
    formsDesaparecidos: [] as string[],
    errors: [] as string[],
  };

  try {
    const [cutoffMeta] = await db()`select value from rse_meta where key = 'historico_cutoff'`;
    const cutoff = (cutoffMeta?.value as { submitted_at?: string } | undefined)?.submitted_at ?? null;
    summary.cutoff = cutoff;

    const forms = await listAllForms();

    // tipo/lingua são curados à mão por form (não vêm do Tally) — ler o que já existe antes
    // de fazer upsert, para não apagar uma curadoria feita entretanto.
    const existingForms = (await db()`select tally_form_id, tipo, lingua from rse_forms`) as {
      tally_form_id: string;
      tipo: string | null;
      lingua: string | null;
    }[];
    const curatedByFormId = new Map(existingForms.map((f) => [f.tally_form_id, f]));

    for (const form of forms) {
      try {
        const existente = curatedByFormId.get(form.id);
        // Classificação à mão ganha; sem ela, deduz-se do nome (sem isto as respostas entravam
        // sem secção e não apareciam no relatório).
        const curated = { tipo: existente?.tipo ?? inferirTipoForm(form.name), lingua: existente?.lingua ?? inferirLingua(form.name) };
        if (!dryRun) {
          await db()`
            insert into rse_forms (tally_form_id, name, workspace_id, tipo, lingua, last_synced_at)
            values (${form.id}, ${form.name}, ${form.workspaceId}, ${curated.tipo}, ${curated.lingua}, now())
            on conflict (tally_form_id) do update set
              name = excluded.name, workspace_id = excluded.workspace_id, tipo = excluded.tipo,
              lingua = excluded.lingua, last_synced_at = excluded.last_synced_at
          `;
        }

        const formData = await fetchFormSubmissions(form.id);
        const allSubmissions = extractSubmissions(formData);
        summary.submissionsFetched += allSubmissions.length;

        const submissions = cutoff ? allSubmissions.filter((sub) => sub.submittedAt > cutoff) : allSubmissions;
        summary.submissionsAposCorte += submissions.length;

        const rows = submissions.flatMap((sub) => {
          const parsed = parseIdentifier(sub.clientRaw);
          if (isUnresolved(parsed)) summary.rowsPendentesPorResolver += 1;
          return sub.answers.map((a) => ({
            tally_form_id: form.id,
            submission_id: sub.submissionId,
            respondent_id: sub.respondentId,
            submitted_at: sub.submittedAt,
            client_raw: sub.clientRaw,
            sigla: parsed.sigla,
            programa: parsed.programa,
            turma: parsed.turma,
            section: curated.tipo,
            lang: curated.lingua,
            question_id: a.questionId,
            question: a.question,
            answer_value: a.answerValue,
            answer_text: a.answerText,
            origem: "tally_api" as const,
          }));
        });

        if (!dryRun && rows.length > 0) {
          await upsertResponses(rows);
        }
        summary.rowsWritten += dryRun ? 0 : rows.length;

        // Espelho: tudo o que o Tally devolveu agora (uma entrada mínima por submissão sem
        // respostas, para não a confundir com uma apagada).
        const presentes = submissions.flatMap((sub): { submission_id: string; question_id: string | null; question: string | null }[] =>
          sub.answers.length > 0
            ? sub.answers.map((a) => ({ submission_id: sub.submissionId, question_id: a.questionId, question: a.question }))
            : [{ submission_id: sub.submissionId, question_id: null, question: null }],
        );
        const espelho = await espelharForm(form.id, cutoff, presentes, !dryRun);
        if (espelho.bloqueado) summary.avisosEspelho.push(`form ${form.id} (${form.name}): ${espelho.bloqueado}`);
        else {
          summary.submissoesRemovidas.push(...espelho.submissoesARetirar.map((s) => ({ form: form.id, submissionId: s })));
          summary.linhasRemovidas += espelho.linhasARetirar;
        }
        summary.formsProcessed += 1;
      } catch (e: unknown) {
        summary.errors.push(`form ${form.id} (${form.name}): ${(e as Error).message}`);
      }
    }

    // Form apagado inteiro no Tally: não se retira sozinho (pode ser um form arquivado de
    // propósito) — fica só o aviso.
    const idsTally = new Set(forms.map((f) => f.id));
    const comRespostas = (await db()`select distinct tally_form_id from rse_responses where origem = 'tally_api'`) as { tally_form_id: string }[];
    summary.formsDesaparecidos = comRespostas.map((r) => r.tally_form_id).filter((id) => !idsTally.has(id));

    return NextResponse.json(summary);
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message, ...summary }, { status: 500 });
  }
}
