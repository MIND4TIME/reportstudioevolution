import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { listAllForms, fetchFormSubmissions, extractSubmissions } from "@/lib/tally";
import { parseIdentifier, isUnresolved } from "@/lib/parse-identifier";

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

function isEnabled() {
  return process.env.RSE_INGEST_ENABLED === "true";
}

/** Endpoints de cron podem ser chamados por qualquer pessoa se a URL vazar — protege com um
 * segredo simples quando definido. Sem RSE_CRON_SECRET (dev local), não bloqueia nada. */
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.RSE_CRON_SECRET;
  if (!secret) return true;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const dryRun = !isEnabled();
  const summary = {
    dryRun,
    cutoff: null as string | null,
    formsProcessed: 0,
    submissionsFetched: 0,
    submissionsAposCorte: 0,
    rowsWritten: 0,
    rowsPendentesPorResolver: 0,
    errors: [] as string[],
  };

  try {
    const { data: cutoffMeta } = await supabase.from("rse_meta").select("value").eq("key", "historico_cutoff").maybeSingle();
    const cutoff = (cutoffMeta?.value as { submitted_at?: string } | undefined)?.submitted_at ?? null;
    summary.cutoff = cutoff;

    const forms = await listAllForms();

    // tipo/lingua são curados à mão por form (não vêm do Tally) — ler o que já existe antes
    // de fazer upsert, para não apagar uma curadoria feita entretanto.
    const { data: existingForms } = await supabase.from("rse_forms").select("tally_form_id, tipo, lingua");
    const curatedByFormId = new Map((existingForms ?? []).map((f) => [f.tally_form_id, f]));

    for (const form of forms) {
      try {
        const curated = curatedByFormId.get(form.id);
        if (!dryRun) {
          const { error } = await supabase
            .from("rse_forms")
            .upsert(
              {
                tally_form_id: form.id,
                name: form.name,
                workspace_id: form.workspaceId,
                tipo: curated?.tipo ?? null,
                lingua: curated?.lingua ?? null,
                last_synced_at: new Date().toISOString(),
              },
              { onConflict: "tally_form_id" },
            );
          if (error) throw error;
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
            section: curated?.tipo ?? null,
            lang: curated?.lingua ?? null,
            question_id: a.questionId,
            question: a.question,
            answer_value: a.answerValue,
            answer_text: a.answerText,
          }));
        });

        if (!dryRun && rows.length > 0) {
          const { error } = await supabase
            .from("rse_responses")
            .upsert(rows, { onConflict: "submission_id,question_id,question" });
          if (error) throw error;
        }
        summary.rowsWritten += dryRun ? 0 : rows.length;
        summary.formsProcessed += 1;
      } catch (e: unknown) {
        summary.errors.push(`form ${form.id} (${form.name}): ${(e as Error).message}`);
      }
    }

    return NextResponse.json(summary);
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message, ...summary }, { status: 500 });
  }
}
