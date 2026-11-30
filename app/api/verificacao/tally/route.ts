import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { listAllForms, fetchFormSubmissions, extractSubmissions } from "@/lib/tally";

// Verificação Tally → ReportStudio: para cada form, as submissões do Tally depois da data de
// corte (antes disso o histórico veio pela migração, com outros ids) estão todas na base?
// Só lê (Tally e base própria). Devolve também a resposta mais recente "seguida" de ponta a ponta.

export const maxDuration = 300;

export async function GET() {
  try {
    const [cutoffMeta] = await db()`select value from rse_meta where key = 'historico_cutoff'`;
    const cutoff = (cutoffMeta?.value as { submitted_at?: string } | undefined)?.submitted_at ?? null;
    const corte = cutoff ? new Date(cutoff).getTime() : 0;

    const base = (await db()`
      select tally_form_id, submission_id, count(*)::int as linhas,
             bool_or(sigla is null or programa is null or turma is null) as sem_id,
             bool_or(section is null) as sem_seccao,
             max(sigla) as sigla, max(programa) as programa, max(turma) as turma
      from rse_responses where submission_id is not null and (origem is null or origem in ('tally', 'tally_api'))
      group by 1, 2`) as {
      tally_form_id: string;
      submission_id: string;
      linhas: number;
      sem_id: boolean;
      sem_seccao: boolean;
      sigla: string | null;
      programa: string | null;
      turma: string | null;
    }[];
    const naBase = new Map(base.map((b) => [b.submission_id, b]));

    const forms = await listAllForms();
    let ultima: { form: string; submissionId: string; submittedAt: string; clientRaw: string | null; respostasNoTally: number } | null = null;
    const porForm = [];
    for (const f of forms) {
      const subs = extractSubmissions(await fetchFormSubmissions(f.id)).filter((s) => new Date(s.submittedAt).getTime() > corte);
      if (subs.length === 0) continue;
      // Submissões sem nenhuma resposta (submit em branco) não têm nada para guardar — contam à parte.
      const vazias = subs.filter((s) => s.answers.length === 0 && s.ignoradas.length === 0).length;
      const emFalta = subs.filter((s) => !naBase.has(s.submissionId) && (s.answers.length > 0 || s.ignoradas.length > 0));
      const tiposIgnorados = [...new Set(subs.flatMap((s) => s.ignoradas.map((i) => i.tipo)))];
      const respostasIgnoradas = subs.reduce((n, s) => n + s.ignoradas.length, 0);
      const incompletas = subs.filter((s) => {
        const b = naBase.get(s.submissionId);
        const comValor = s.answers.filter((a) => a.answerValue !== null || (a.answerText ?? "").trim() !== "").length;
        return b && b.linhas < comValor;
      });
      const semId = subs.filter((s) => naBase.get(s.submissionId)?.sem_id).length;
      // Na base mas sem secção (nem assessment nem avaliação) = não aparece no relatório.
      const semSeccao = subs.filter((s) => naBase.get(s.submissionId)?.sem_seccao).length;
      porForm.push({
        semSeccao,
        form: f.name,
        tally: subs.length,
        naBase: subs.length - emFalta.length - vazias,
        vazias,
        emFalta: emFalta.map((s) => s.submissionId),
        incompletas: incompletas.length,
        semIdentificador: semId,
        respostasIgnoradas,
        tiposIgnorados,
      });
      for (const s of subs) {
        if (!ultima || s.submittedAt > ultima.submittedAt) {
          ultima = { form: f.name, submissionId: s.submissionId, submittedAt: s.submittedAt, clientRaw: s.clientRaw, respostasNoTally: s.answers.length };
        }
      }
    }
    const b = ultima ? naBase.get(ultima.submissionId) : undefined;
    const exemplo = ultima && {
      ...ultima,
      naBase: Boolean(b),
      linhasNaBase: b?.linhas ?? 0,
      identificador: b && !b.sem_id ? `${b.sigla} ${b.programa} ${b.turma}` : null,
      relatorio: b && !b.sem_id ? `/relatorio?sigla=${encodeURIComponent(b.sigla!)}&programa=${encodeURIComponent(b.programa!)}&turma=${encodeURIComponent(b.turma!)}` : null,
    };
    const totais = porForm.reduce(
      (t, f) => ({
        tally: t.tally + f.tally,
        naBase: t.naBase + f.naBase,
        vazias: t.vazias + f.vazias,
        emFalta: t.emFalta + f.emFalta.length,
        incompletas: t.incompletas + f.incompletas,
        semIdentificador: t.semIdentificador + f.semIdentificador,
        semSeccao: t.semSeccao + f.semSeccao,
        respostasIgnoradas: t.respostasIgnoradas + f.respostasIgnoradas,
      }),
      { tally: 0, naBase: 0, vazias: 0, emFalta: 0, incompletas: 0, semIdentificador: 0, semSeccao: 0, respostasIgnoradas: 0 },
    );
    return NextResponse.json({ cutoff, totais, porForm: porForm.sort((a, b) => b.emFalta.length - a.emFalta.length || b.tally - a.tally), exemplo });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
