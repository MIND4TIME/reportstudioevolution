// Aplica db/*.sql à base própria no Neon (DATABASE_URL). Idempotente (create if not exists).
import { Pool } from "@neondatabase/serverless";
import { readFileSync, readdirSync } from "node:fs";
process.loadEnvFile(".env.local");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
for (const f of readdirSync("db").filter((f) => f.endsWith(".sql")).sort()) {
  await pool.query(readFileSync(`db/${f}`, "utf8"));
  console.log("ok", f);
}
const { rows } = await pool.query("select table_name from information_schema.tables where table_schema='public' order by 1");
console.log(rows.map((r) => r.table_name).join(", "));
await pool.end();
