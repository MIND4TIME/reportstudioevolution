import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";

// QUALIS — rota só de leitura para o Apps Script (UrlFetchApp) calcular, por turma, a média de
// FORMADOR e de RECOMENDARIA (1–5) na folha "Cursos Todos". Espelha as regras de
// QUALIS/medias-cursos-todos.gs (tipoColuna_ + ESCALA). Devolve só números e a chave da turma:
// nunca emails, nomes nem texto livre.
//
// Auth: header `Authorization: Bearer <RSE_QUALIS_TOKEN>`. Sem a variável definida a rota
// fica fechada (401 sempre) — ao contrário do cron, aqui não há modo "dev aberto".
//
// Resposta: { geradoEm, turmas: [{ ident, primeira, submissoes, nps: number[], formador: number[] }] }
// Arrays (em vez de médias) para o .gs manter o seu Math.round(x*10)/10 e o resto da lógica.

// Atenção: o db`` do Neon usa as strings "cooked" do template — '\s' viraria 's'. Por isso classes POSIX.
export const dynamic = "force-dynamic";

function isAuthorized(req: NextRequest): boolean {
  const token = process.env.RSE_QUALIS_TOKEN;
  if (!token) return false;
  const sent = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(sent);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const rows = await db()`
      with base as (
        select btrim(regexp_replace(client_raw, '[[:space:]]+', ' ', 'g')) as ident,
               submitted_at,
               coalesce(submission_id, respondent_id, id::text) as sub,
               answer_value,
               case
                 when question ~* '(reason|razõ|razo|razao|motivo|porque|why|clube|club|newsletter)' then null
                 when question ~* '(recomendar|recommend)' then 'nps'
                 when question ~* '(formador|trainer|[[:<:]]coach[[:>:]])' then 'formador'
               end as tipo
        from rse_responses
        where section = 'evaluation' and client_raw is not null and btrim(client_raw) <> ''
      )
      select ident,
             min(submitted_at) as primeira,
             count(distinct sub)::int as submissoes,
             coalesce(array_agg(answer_value::float8 order by submitted_at, sub)
               filter (where tipo = 'nps' and answer_value between 1 and 5), '{}') as nps,
             coalesce(array_agg(answer_value::float8 order by submitted_at, sub)
               filter (where tipo = 'formador' and answer_value between 1 and 5), '{}') as formador
      from base
      group by ident
      order by ident
    `;
    return NextResponse.json({ geradoEm: new Date().toISOString(), turmas: rows });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
