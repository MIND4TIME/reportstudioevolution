import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";

// QUALIS — rota só de leitura para o Apps Script (UrlFetchApp) calcular, por turma, a média de
// FORMADOR e de RECOMENDARIA (1–5) na folha "Cursos Todos". Espelha as regras de
// QUALIS/medias-cursos-todos.gs (tipoColuna_ + ESCALA). Devolve só números e a chave da turma:
// nunca emails, nomes nem texto livre.
//
// Respeita a /curadoria: respostas corrigidas lá contam para a turma corrigida (ver CTE `resp`).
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
      with resp as (
        -- Curada = corrigida na /curadoria (atribuição por resposta ou regra por ?client=), ou sem
        -- ?client= nenhum. Nesses casos a turma certa é a da curadoria (sigla + programa + turma,
        -- que já inclui o período, ex. "CMP_GP P365 T4 nov.25"); nos outros, o ?client= original.
        select r.*,
               (nullif(btrim(r.client_raw), '') is null
                or exists (select 1 from rse_atribuicoes a
                            where a.chave = coalesce(r.submission_id, 'r:' || r.respondent_id))
                or exists (select 1 from rse_regras_client g where g.client_raw = btrim(r.client_raw))
               ) as curada
        from rse_responses r
        where r.section = 'evaluation'
      ),
      base as (
        select btrim(regexp_replace(
                 case when curada and sigla is not null and programa is not null and turma is not null
                      then concat_ws(' ', sigla, programa, turma)
                      else client_raw end,
                 '[[:space:]]+', ' ', 'g')) as ident,
               submitted_at,
               coalesce(submission_id, respondent_id, id::text) as sub,
               answer_value,
               case
                 when question ~* '(reason|razõ|razo|razao|motivo|porque|why|clube|club|newsletter)' then null
                 when question ~* '(recomendar|recommend)' then 'nps'
                 when question ~* '(formador|trainer|[[:<:]]coach[[:>:]])' then 'formador'
               end as tipo
        from resp
      )
      select ident,
             min(submitted_at) as primeira,
             count(distinct sub)::int as submissoes,
             coalesce(array_agg(answer_value::float8 order by submitted_at, sub)
               filter (where tipo = 'nps' and answer_value between 1 and 5), '{}') as nps,
             coalesce(array_agg(answer_value::float8 order by submitted_at, sub)
               filter (where tipo = 'formador' and answer_value between 1 and 5), '{}') as formador
      from base
      where ident is not null and ident <> ''
      group by ident
      order by ident
    `;
    return NextResponse.json({ geradoEm: new Date().toISOString(), turmas: rows });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
