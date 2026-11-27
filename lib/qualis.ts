import { db } from "@/lib/db";

// QUALIS — notas de Formador e Recomendaria (1–5) por turma, a partir das respostas da base própria.
// Partilhado pela rota do Apps Script (/api/qualis/medias) e pelo ecrã /curadoria/qualis.
// Atenção: o db`` do Neon usa as strings "cooked" do template — uma barra invertida perde-se ('\\s' vira 's'). Por isso classes POSIX.

export interface TurmaQualis {
  ident: string;
  primeira: string | null;       // 1.ª resposta (ISO)
  submissoes: number;
  nps: number[];
  formador: number[];
  porFormador: Record<string, number[]>; // só quando a pergunta diz o nome do formador
}

export interface RegraQualis {
  ident: string;
  novoIdent: string | null;
  excluida: boolean;
  manual: boolean;
  mes: string | null;            // AAAAMM
  nps: number | null;
  formador: number | null;
  quem: string | null;
  nota: string | null;
  updatedAt: string;
}

export interface TurmaFinal extends TurmaQualis {
  manual: boolean;
  fixo: { nps: number | null; formador: number | null } | null; // valores fixos da curadoria
  quem: string | null;
  juntou: string[];              // identificadores cujas respostas vieram para esta turma
}

/** Respostas por turma, já com a curadoria das respostas (atribuições e regras de ?client=). */
export async function turmasQualis(): Promise<TurmaQualis[]> {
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
               end as tipo,
               -- Nome do formador quando a pergunta o diz ("O formador Gonçalo Fidalgo reunia…",
               -- "A formadora Dulce Silva…"): palavras seguidas começadas por maiúscula. Senão null.
               substring(question from '(?:formadora?|trainer|coach)[[:space:]]+([[:upper:]][^[:space:]]*(?:[[:space:]]+[[:upper:]][^[:space:]]*)*)') as formador_nome
        from resp
      ),
      por_formador as (
        select ident, json_object_agg(formador_nome, notas) as por_formador
        from (
          select ident, formador_nome,
                 array_agg(answer_value::float8 order by submitted_at, sub) as notas
          from base
          where tipo = 'formador' and formador_nome is not null and answer_value between 1 and 5
            and ident is not null and ident <> ''
          group by ident, formador_nome
        ) x
        group by ident
      )
      select b.ident,
             min(submitted_at) as primeira,
             count(distinct sub)::int as submissoes,
             coalesce(array_agg(answer_value::float8 order by submitted_at, sub)
               filter (where tipo = 'nps' and answer_value between 1 and 5), '{}') as nps,
             coalesce(array_agg(answer_value::float8 order by submitted_at, sub)
               filter (where tipo = 'formador' and answer_value between 1 and 5), '{}') as formador,
             coalesce(max(p.por_formador::text)::json, '{}'::json) as "porFormador"
      from base b
      left join por_formador p on p.ident = b.ident
      where b.ident is not null and b.ident <> ''
      group by b.ident
      order by b.ident
    `;
  return rows as unknown as TurmaQualis[];
}

export async function regrasQualis(): Promise<RegraQualis[]> {
  const rows = await db()`
    select ident, novo_ident as "novoIdent", excluida, manual, mes,
           nps::float8 as nps, formador::float8 as formador, quem, nota, updated_at as "updatedAt"
    from qualis_turmas order by ident`;
  return rows as unknown as RegraQualis[];
}

const media = (a: number[]) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null);
export { media as mediaQualis };

/** Aplica as regras da /curadoria/qualis: juntar/renomear, excluir, valores fixos, turmas manuais. */
export function aplicarRegrasQualis(
  turmas: TurmaQualis[],
  regras: RegraQualis[],
): { turmas: TurmaFinal[]; excluidas: string[]; renomeadas: Record<string, string> } {
  const regraDe = new Map(regras.map((r) => [r.ident, r]));
  const destino = (ident: string) => {
    // segue a cadeia de renomeações (A→B→C), sem ciclos
    const vistos = new Set<string>();
    let atual = ident;
    while (regraDe.get(atual)?.novoIdent && !vistos.has(atual)) {
      vistos.add(atual);
      atual = regraDe.get(atual)!.novoIdent!.trim();
    }
    return atual;
  };
  const out = new Map<string, TurmaFinal>();
  const nova = (ident: string): TurmaFinal => ({
    ident, primeira: null, submissoes: 0, nps: [], formador: [], porFormador: {}, manual: false, fixo: null, quem: null, juntou: [],
  });
  for (const t of turmas) {
    const id = destino(t.ident);
    const o = out.get(id) ?? nova(id);
    o.nps.push(...t.nps);
    o.formador.push(...t.formador);
    for (const [n, a] of Object.entries(t.porFormador ?? {})) (o.porFormador[n] ??= []).push(...a);
    o.submissoes += t.submissoes;
    if (t.primeira && (!o.primeira || t.primeira < o.primeira)) o.primeira = t.primeira;
    if (id !== t.ident) o.juntou.push(t.ident);
    out.set(id, o);
  }
  for (const r of regras) {
    if (r.novoIdent) continue; // regra de renomear: já aplicada
    const id = r.ident;
    if (r.manual && !out.has(id)) out.set(id, nova(id));
    const o = out.get(id);
    if (!o) continue;
    if (r.quem) o.quem = r.quem; // formadores da turma (iniciais, ex. "DS, GF") → uma linha por formador na folha
    if (r.manual) {
      o.manual = true;
      if (r.mes && !o.primeira) o.primeira = new Date(Date.UTC(+r.mes.slice(0, 4), +r.mes.slice(4) - 1, 15)).toISOString();
    }
    if (r.nps != null || r.formador != null) o.fixo = { nps: r.nps, formador: r.formador };
  }
  const excluidas = regras.filter((r) => r.excluida && !r.novoIdent).map((r) => r.ident);
  for (const e of excluidas) out.delete(e);
  // antigo → destino final: o script da folha renomeia a linha da turma antiga (ou apaga-a, se a nova já tiver linha)
  const renomeadas = Object.fromEntries(regras.filter((r) => r.novoIdent).map((r) => [r.ident, destino(r.ident)]));
  return { turmas: [...out.values()].sort((a, b) => a.ident.localeCompare(b.ident)), excluidas, renomeadas };
}
