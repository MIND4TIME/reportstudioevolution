// Importação ÚNICA do histórico das Google Sheets (ticket 05, parte 2) a partir de um plano JSON
// gerado fora do repo (as Sheets têm dados de clientes — nunca entram no git).
// Insere com origem 'sheet_backfill' e atribuições com origem 'sheet' — reversível:
//   delete from rse_responses where origem = 'sheet_backfill';
//   delete from rse_atribuicoes where origem = 'sheet';
// Idempotente: on conflict do nothing. Uso: node scripts/aplicar-sheets.mjs <plano.json>
import { Pool } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";
process.loadEnvFile(".env.local");

const plano = JSON.parse(readFileSync(process.argv[2], "utf8"));
const p = new Pool({ connectionString: process.env.DATABASE_URL });
const conta = async () => (await p.query("select count(*)::int n from rse_responses")).rows[0].n;

const antes = await conta();
for (const f of plano.formularios) {
  await p.query("insert into rse_forms (tally_form_id, name, tipo, lingua) values ($1,$2,$3,$4) on conflict (tally_form_id) do nothing", [
    f.tally_form_id, f.name, f.tipo, f.lingua,
  ]);
}
const LOTE = 500;
for (let i = 0; i < plano.inserir.length; i += LOTE) {
  await p.query(
    `insert into rse_responses (tally_form_id, submission_id, respondent_id, submitted_at, client_raw, sigla, programa, turma,
       section, lang, question_id, question, answer_value, answer_text, origem)
     select tally_form_id, submission_id, respondent_id, submitted_at, client_raw, sigla, programa, turma,
       section, lang, question_id, question, answer_value, answer_text, origem
     from jsonb_to_recordset($1::jsonb) as x(tally_form_id text, submission_id text, respondent_id text, submitted_at timestamptz,
       client_raw text, sigla text, programa text, turma text, section text, lang text, question_id text, question text,
       answer_value numeric, answer_text text, origem text)
     on conflict (submission_id, question_id, question) do nothing`,
    [JSON.stringify(plano.inserir.slice(i, i + LOTE))],
  );
}
for (const a of plano.atribuir) {
  await p.query(
    `insert into rse_atribuicoes (chave, sigla, programa, turma, client_raw, origem) values ($1,$2,$3,$4,$5,'sheet')
     on conflict (chave) do nothing`,
    [a.chave, a.sigla, a.programa, a.turma, a.client_raw],
  );
}
const atr = await p.query(`
  update rse_responses r set sigla = a.sigla, programa = a.programa, turma = a.turma
  from rse_atribuicoes a
  where a.chave = coalesce(r.submission_id, 'r:' || r.respondent_id)
    and (r.sigla is distinct from a.sigla or r.programa is distinct from a.programa or r.turma is distinct from a.turma)
  returning 1`);
const depois = await conta();
console.log({ antes, depois, inseridas: depois - antes, linhasAtribuidas: atr.rowCount });
await p.end();
