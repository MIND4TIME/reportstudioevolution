// Preenche o submission_id das linhas migradas do histórico sem ele (tally_form_id 'migrado-05').
// O ID existe no Tally — perdeu-se na migração (ticket 05). Para cada envio (respondent_id +
// submitted_at ao segundo):
//  • se o mesmo envio já tem outras linhas na base COM submission_id (no histórico migrado é um
//    UUID antigo do m4t-op, não o ID do Tally), usa esse — senão a submissão ficava partida em duas;
//  • senão, o ID da submissão do Tally do mesmo respondente e hora (só se houver exatamente uma).
// Só a base própria (Neon); não toca no Tally nem na produção do m4t-op.
// Uso: node scripts/preencher-submission-id.mjs            → dry-run (só mostra)
//      node scripts/preencher-submission-id.mjs --aplicar  → grava + db/backfill/submission-ids-<data>.json
// Reverter: update rse_responses set submission_id = null where id = any(<ids do JSON>).
import { Pool } from "@neondatabase/serverless";
import { mkdirSync, writeFileSync } from "node:fs";
process.loadEnvFile(".env.local");

const APLICAR = process.argv.includes("--aplicar");
const KEY = process.env.TALLY_API_KEY;
if (!KEY) throw new Error("TALLY_API_KEY em falta");

async function tally(path) {
  for (let t = 0; ; t++) {
    const r = await fetch(`https://api.tally.so${path}`, { headers: { Authorization: `Bearer ${KEY}` } });
    if (r.status === 429 && t < 5) {
      await new Promise((ok) => setTimeout(ok, 2 ** (t + 1) * 1000));
      continue;
    }
    if (!r.ok) throw new Error(`Tally ${path} → HTTP ${r.status}`);
    return r.json();
  }
}
const segundo = (iso) => new Date(iso).toISOString().slice(0, 19); // "2026-09-08T15:53:45"
const chave = (resp, iso) => `${resp}|${segundo(iso)}`;

// 1. Todas as submissões do Tally (todos os forms).
const forms = [];
for (let page = 1; ; page++) {
  const d = await tally(`/forms?limit=100&page=${page}`);
  forms.push(...(d.items ?? []));
  if (!d.hasMore) break;
}
const doTally = new Map(); // chave → [{ submissionId, formId }]
for (const f of forms) {
  for (let page = 1; ; page++) {
    const d = await tally(`/forms/${f.id}/submissions?limit=100&page=${page}`);
    for (const s of d.submissions ?? []) {
      const k = chave(s.respondentId, s.submittedAt);
      if (!doTally.has(k)) doTally.set(k, []);
      doTally.get(k).push({ submissionId: s.id, formId: f.id, form: f.name });
    }
    if (!d.hasMore) break;
  }
}
console.log(`Tally: ${forms.length} forms, ${doTally.size} envios`);

// 2. Linhas sem submission_id, por envio.
const p = new Pool({ connectionString: process.env.DATABASE_URL });
const { rows } = await p.query(
  `select id, respondent_id, submitted_at, sigla, programa, turma, section, question_id, question
   from rse_responses where submission_id is null and respondent_id is not null and submitted_at is not null`,
);
const envios = new Map();
for (const r of rows) {
  const k = chave(r.respondent_id, r.submitted_at);
  if (!envios.has(k)) envios.set(k, []);
  envios.get(k).push(r);
}

// Envios que já têm linhas com submission_id na base (UUID antigo).
const { rows: irmas } = await p.query(
  `select distinct respondent_id, submitted_at, submission_id from rse_responses
   where submission_id is not null and (respondent_id, submitted_at) in
     (select respondent_id, submitted_at from rse_responses where submission_id is null)`,
);
const naBase = new Map();
for (const r of irmas) {
  const k = chave(r.respondent_id, r.submitted_at);
  if (!naBase.has(k)) naBase.set(k, new Set());
  naBase.get(k).add(r.submission_id);
}

// 3. Emparelhar. Um só candidato = seguro; zero ou vários = fica como está.
const plano = [];
const semPar = [];
const ambiguos = [];
for (const [k, linhas] of envios) {
  const base = [...(naBase.get(k) ?? [])];
  if (base.length === 1) {
    plano.push({ k, submissionId: base[0], form: "(já na base)", linhas, daBase: true });
    continue;
  }
  if (base.length > 1) {
    ambiguos.push({ k, linhas: linhas.length, scope: `${linhas[0].sigla} ${linhas[0].programa} ${linhas[0].turma}`, motivo: "vários IDs na base" });
    continue;
  }
  const c = doTally.get(k) ?? [];
  if (c.length === 1) plano.push({ k, submissionId: c[0].submissionId, form: c[0].form, linhas });
  else (c.length === 0 ? semPar : ambiguos).push({ k, linhas: linhas.length, scope: `${linhas[0].sigla} ${linhas[0].programa} ${linhas[0].turma}` });
}
// Conflito com o índice único (submission_id, question_id, question) — a submissão já tem essa pergunta?
for (const e of plano) {
  const { rows: ja } = await p.query(
    `select question_id, question from rse_responses where submission_id = $1`,
    [e.submissionId],
  );
  const existentes = new Set(ja.map((x) => `${x.question_id}|${x.question}`));
  e.conflitos = e.linhas.filter((l) => existentes.has(`${l.question_id}|${l.question}`)).length;
  e.juntaAExistente = ja.length > 0;
}
const seguros = plano.filter((e) => e.conflitos === 0);
console.log({
  envios_sem_id: envios.size,
  linhas_sem_id: rows.length,
  emparelhados: plano.length,
  linhas_emparelhadas: seguros.reduce((n, e) => n + e.linhas.length, 0),
  juntam_a_submissao_existente: seguros.filter((e) => e.juntaAExistente).length,
  id_da_base_uuid_antigo: seguros.filter((e) => e.daBase).length,
  id_do_tally: seguros.filter((e) => !e.daBase).length,
  com_conflito_de_pergunta: plano.filter((e) => e.conflitos > 0).length,
  sem_par_no_tally: semPar.length,
  ambiguos: ambiguos.length,
});
if (semPar.length) console.log("sem par (até 10):", semPar.slice(0, 10));
if (ambiguos.length) console.log("ambíguos:", ambiguos.slice(0, 10));
const exemplo = seguros.find((e) => e.linhas[0].turma === "T8 set. 26") ?? seguros[0];
if (exemplo) console.log("exemplo:", exemplo.k, "→", exemplo.submissionId, `(${exemplo.form})`);

if (!APLICAR) {
  console.log("\nDry-run. Para gravar: --aplicar");
  await p.end();
  process.exit(0);
}

// 4. Gravar numa transação e guardar o que mudou (ids das linhas, sem dados de clientes).
const cliente = await p.connect();
try {
  await cliente.query("begin");
  for (const e of seguros) {
    await cliente.query(`update rse_responses set submission_id = $1 where id = any($2) and submission_id is null`, [
      e.submissionId,
      e.linhas.map((l) => l.id),
    ]);
  }
  await cliente.query("commit");
} catch (err) {
  await cliente.query("rollback");
  throw err;
} finally {
  cliente.release();
}
const data = new Date().toISOString().slice(0, 10);
mkdirSync("db/backfill", { recursive: true });
const ficheiro = `db/backfill/submission-ids-${data}.json`;
writeFileSync(
  ficheiro,
  JSON.stringify({ nota: "Linhas de rse_responses cujo submission_id era null e foi preenchido a partir do Tally. Reverter: set submission_id = null where id = any(ids).", ids: seguros.flatMap((e) => e.linhas.map((l) => l.id)) }, null, 1),
);
console.log(`Gravado. ${seguros.length} envios. Lista para reverter: ${ficheiro}`);
await p.end();
