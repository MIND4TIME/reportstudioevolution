// Importa db/seed/curadoria-*.json para as tabelas report_* da base própria (Neon).
// Só corre se as tabelas estiverem vazias — depois disto a curadoria edita-se no /curadoria e o
// seed deixa de ser fonte. No fim imprime md5 por tabela para comparar com a produção.
import { Pool } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";
process.loadEnvFile(".env.local");

const seed = JSON.parse(readFileSync(process.argv[2] ?? "db/seed/curadoria-2026-11-02.json", "utf8"));
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const { rows } = await pool.query(
  "select (select count(*) from report_program_config) + (select count(*) from report_question_labels) + (select count(*) from report_text_questions) as n",
);
if (Number(rows[0].n) > 0) {
  console.log("tabelas já têm dados — nada importado");
} else {
  for (const c of seed.program_config) {
    await pool.query(
      "insert into report_program_config (programa, titulo, subtitulo, subtitle_en, locked, skip_assessment_charts) values ($1,$2,$3,$4,$5,$6)",
      [c.programa, c.titulo, c.subtitulo, c.subtitle_en, c.locked, c.skip_assessment_charts],
    );
  }
  for (const l of seed.question_labels) {
    await pool.query("insert into report_question_labels (question, label, sort_order) values ($1,$2,$3)", [l.question, l.label, l.sort_order]);
  }
  for (const t of seed.text_questions) {
    await pool.query("insert into report_text_questions (tipo, programa, question) values ($1,$2,$3)", [t.tipo, t.programa, t.question]);
  }
  console.log("importado:", seed.program_config.length, seed.question_labels.length, seed.text_questions.length);
}

// Hash por linha, agregado pela ordem do próprio hash — não depende da collation (o Neon e o
// Supabase ordenam texto de forma diferente). Correr a mesma query em public.report_* da produção.
const h = (cols, t) => `(select count(*) || ':' || md5(string_agg(h, ',' order by h)) from (select md5(concat_ws('|', ${cols})) h from ${t}) x)`;
const hash = await pool.query(`select
  ${h("programa, titulo, subtitulo, subtitle_en, locked, skip_assessment_charts", "report_program_config")} as program_config,
  ${h("question, label, sort_order", "report_question_labels")} as question_labels,
  ${h("tipo, programa, question", "report_text_questions")} as text_questions`);
console.log(hash.rows[0]);
await pool.end();
