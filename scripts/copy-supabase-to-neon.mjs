// Cópia única da base própria antiga (Supabase wljjwudodkcyibhrurqi) para o Neon (ADR 0002).
// Lê via PostgREST com a service role (paginado a 1000), escreve no Neon preservando ids e
// created_at. Idempotente: on conflict (id) do nothing. Uso: node scripts/copy-supabase-to-neon.mjs
import { createClient } from "@supabase/supabase-js";
import { Pool } from "@neondatabase/serverless";
process.loadEnvFile(".env.local");

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
});
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function readAll(table) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select("*").order(table === "rse_meta" ? "key" : "id").range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

async function copy(table, conflict) {
  const rows = await readAll(table);
  if (rows.length === 0) return console.log(table, "0 linhas");
  const cols = Object.keys(rows[0]);
  for (let i = 0; i < rows.length; i += 1000) {
    const chunk = rows.slice(i, i + 1000);
    await pool.query(
      `insert into ${table} (${cols.join(",")})
       select ${cols.join(",")} from jsonb_populate_recordset(null::${table}, $1::jsonb)
       on conflict (${conflict}) do nothing`,
      [JSON.stringify(chunk)],
    );
  }
  const { rows: [{ n }] } = await pool.query(`select count(*)::int n from ${table}`);
  console.log(table, "origem:", rows.length, "neon:", n);
}

await copy("rse_forms", "id");
await copy("rse_meta", "key");
await copy("rse_turma_overrides", "id");
await copy("rse_responses", "id");
await pool.end();
