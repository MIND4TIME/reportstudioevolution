import { NextRequest, NextResponse } from "next/server";
import { db, aplicarAtribuicoes } from "@/lib/db";

// Fila "por resolver" do 01/08: respostas sem sigla/programa/turma completos (?client= vazio ou
// ilegível no Tally). UMA LINHA POR RESPOSTA — antes juntava todas as vazias num grupo só e
// corrigi-lo atribuía-as todas ao mesmo cliente.
// A atribuição fica registada em rse_atribuicoes (durável: a ingestão reaplica-a sempre) e é
// aplicada a rse_responses. Base própria — nunca a produção.

const CHAVE = "coalesce(r.submission_id, 'r:' || r.respondent_id)";

export async function GET() {
  try {
    const respostas = (await db().query(
      `select ${CHAVE} as chave,
              coalesce(nullif(trim(max(r.client_raw)), ''), '(vazio)') as "clientRaw",
              max(f.name) as formulario,
              min(r.submitted_at) as "submetidoEm",
              max(r.section) as seccao,
              count(*)::int as linhas,
              max(case when r.question ~* '(^|[^a-z])(nome|name)([^a-z]|$)' and r.answer_text !~* '^\\s*(true|false)\\s*$'
                       then nullif(trim(r.answer_text), '') end) as nome
       from rse_responses r left join rse_forms f on f.tally_form_id = r.tally_form_id
       where r.sigla is null or r.programa is null or r.turma is null
       group by 1
       order by min(r.submitted_at) desc nulls last`,
    )) as { chave: string; clientRaw: string; formulario: string | null; submetidoEm: string | null; seccao: string | null; linhas: number; nome: string | null }[];

    // Identificadores já conhecidos — para sugerir na atribuição, sem ter de adivinhar.
    const conhecidos = (await db()`
      select distinct sigla, programa, turma from rse_responses
      where sigla is not null and programa is not null and turma is not null order by 1, 2, 3
    `) as { sigla: string; programa: string; turma: string }[];

    // Sugestão por resposta: o identificador mais comum entre as respostas JÁ atribuídas do mesmo
    // formulário, submetidas até 30 dias antes/depois. Só sugere — a atribuição é humana.
    const sugestoes = (await db().query(
      `with pend as (
         select ${CHAVE} as chave, max(r.tally_form_id) as form, min(r.submitted_at) as quando
         from rse_responses r where r.sigla is null or r.programa is null or r.turma is null group by 1
       ), cand as (
         select p.chave, x.sigla, x.programa, x.turma, count(distinct coalesce(x.submission_id, x.respondent_id)) as n
         from pend p
         -- Só formulários reais do Tally: a "Migração do histórico" e as Sheets juntam muitos forms.
         join rse_forms f on f.tally_form_id = p.form and f.name not ilike 'Migração do histórico%' and f.tally_form_id not like 'sheet:%'
         join rse_responses x on x.tally_form_id = p.form
          and x.sigla is not null and x.programa is not null and x.turma is not null
          and p.quando is not null and x.submitted_at between p.quando - interval '30 days' and p.quando + interval '30 days'
         group by 1, 2, 3, 4
       )
       select distinct on (chave) chave, sigla || ' ' || programa || ' ' || turma as sugestao, n
       from cand order by chave, n desc`,
    )) as { chave: string; sugestao: string; n: number }[];
    const sugPorChave = new Map(sugestoes.map((s) => [s.chave, s]));
    const comSugestao = respostas.map((r) => ({ ...r, sugestao: sugPorChave.get(r.chave)?.sugestao ?? null, sugestaoN: sugPorChave.get(r.chave)?.n ?? 0 }));

    return NextResponse.json({ respostas: comSugestao, totalLinhas: respostas.reduce((a, r) => a + r.linhas, 0), conhecidos });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { chaves?: string[]; sigla?: string; programa?: string; turma?: string };
    const chaves = Array.isArray(body.chaves) ? body.chaves.filter(Boolean) : [];
    if (chaves.length === 0 || !body.sigla?.trim() || !body.programa?.trim() || !body.turma?.trim()) {
      return NextResponse.json({ error: "respostas, sigla, programa e turma são obrigatórios" }, { status: 400 });
    }
    const sigla = body.sigla.trim().toUpperCase();
    const programa = body.programa.trim().toUpperCase();
    const turma = body.turma.trim();

    for (const chave of chaves) {
      await db()`
        insert into rse_atribuicoes (chave, sigla, programa, turma, client_raw)
        select ${chave}, ${sigla}, ${programa}, ${turma},
               (select max(client_raw) from rse_responses r where coalesce(r.submission_id, 'r:' || r.respondent_id) = ${chave})
        on conflict (chave) do update set sigla = excluded.sigla, programa = excluded.programa,
          turma = excluded.turma, updated_at = now()
      `;
    }
    const linhasAtualizadas = await aplicarAtribuicoes();
    return NextResponse.json({ ok: true, respostas: chaves.length, linhasAtualizadas });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
