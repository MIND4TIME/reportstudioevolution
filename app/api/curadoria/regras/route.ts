import { NextRequest, NextResponse } from "next/server";
import { db, aplicarAtribuicoes } from "@/lib/db";
import { parseIdentifier, proporIdentificador } from "@/lib/parse-identifier";

// Regras para ?client= mal formado (db/010). GET: os ?client= não vazios que estão na fila, cada
// um com a proposta do sistema, + as regras já confirmadas. POST: confirma (ou corrige) uma regra
// e aplica-a. DELETE: retira a regra e devolve as respostas ao que o ?client= dizia.
// Base própria — nunca a produção.

const FILA = "r.sigla is null or r.programa is null or r.turma is null";

export async function GET() {
  try {
    const conhecidos = (await db()`
      select distinct sigla, programa, turma from rse_responses
      where sigla is not null and programa is not null and turma is not null
    `) as { sigla: string; programa: string; turma: string }[];

    const malformados = (await db().query(
      `select trim(r.client_raw) as "clientRaw",
              count(distinct coalesce(r.submission_id, 'r:' || r.respondent_id))::int as respostas,
              string_agg(distinct f.name, ' · ') as formularios
       from rse_responses r left join rse_forms f on f.tally_form_id = r.tally_form_id
       where (${FILA}) and nullif(trim(r.client_raw), '') is not null
         and not exists (select 1 from rse_regras_client g where g.client_raw = trim(r.client_raw))
       group by 1 order by 2 desc`,
    )) as { clientRaw: string; respostas: number; formularios: string | null }[];

    const regras = (await db().query(
      `select g.client_raw as "clientRaw", g.sigla, g.programa, g.turma, g.updated_at as "confirmadaEm",
              (select count(distinct coalesce(r.submission_id, 'r:' || r.respondent_id))::int
               from rse_responses r where trim(r.client_raw) = g.client_raw) as respostas
       from rse_regras_client g order by g.updated_at desc`,
    )) as { clientRaw: string; sigla: string; programa: string; turma: string; confirmadaEm: string; respostas: number }[];

    return NextResponse.json({
      malformados: malformados.map((m) => ({ ...m, proposta: proporIdentificador(m.clientRaw, conhecidos) })),
      regras,
    });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { clientRaw?: string; sigla?: string; programa?: string; turma?: string };
    const clientRaw = body.clientRaw?.trim();
    const sigla = body.sigla?.trim().toUpperCase();
    const programa = body.programa?.trim().toUpperCase();
    const turma = body.turma?.trim().replace(/\s+/g, " ");
    if (!clientRaw || !sigla || !programa || !turma) {
      return NextResponse.json({ error: "?client=, sigla, programa e turma são obrigatórios" }, { status: 400 });
    }
    if (/\s/.test(sigla) || /\s/.test(programa)) {
      return NextResponse.json({ error: "sigla e programa não podem ter espaços" }, { status: 400 });
    }
    await db()`
      insert into rse_regras_client (client_raw, sigla, programa, turma)
      values (${clientRaw}, ${sigla}, ${programa}, ${turma})
      on conflict (client_raw) do update set sigla = excluded.sigla, programa = excluded.programa,
        turma = excluded.turma, updated_at = now()
    `;
    const linhasAtualizadas = await aplicarAtribuicoes();
    return NextResponse.json({ ok: true, linhasAtualizadas });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { clientRaw } = (await req.json()) as { clientRaw?: string };
    if (!clientRaw?.trim()) return NextResponse.json({ error: "?client= obrigatório" }, { status: 400 });
    const raw = clientRaw.trim();
    await db()`delete from rse_regras_client where client_raw = ${raw}`;
    // Volta ao que o próprio ?client= dá (o mesmo parse da ingestão); atribuições manuais ficam.
    const p = parseIdentifier(raw);
    await db()`
      update rse_responses r set sigla = ${p.sigla}, programa = ${p.programa}, turma = ${p.turma}
      where trim(r.client_raw) = ${raw}
        and not exists (select 1 from rse_atribuicoes a where a.chave = coalesce(r.submission_id, 'r:' || r.respondent_id))
    `;
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
