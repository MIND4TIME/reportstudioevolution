import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Só o contrato de leitura (produção do m4t-op) continua no Supabase. A base própria passou
// para o Neon (ADR 0002) — usar `db()` de `@/lib/db`.

/**
 * Contrato de leitura (ticket 04 / ADR 0001): projeto SEPARADO da base própria — a produção
 * real do m4t-op (RSE_CONTRACT_SUPABASE_*), nunca o mesmo Postgres de `getSupabase()`. As
 * únicas views/RPC pelas quais este repo lê essa produção. Nunca `public.*` diretamente —
 * só `rse_contract.*`. Ver SESSION_INDEX.md.
 */
let _contract: SupabaseClient | null = null;
export function contractDB(): SupabaseClient {
  if (!_contract) {
    const url = process.env.RSE_CONTRACT_SUPABASE_URL;
    const key = process.env.RSE_CONTRACT_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("RSE_CONTRACT_SUPABASE_* env vars not set. Ver .env.local.example.");
    _contract = createClient(url, key, { db: { schema: "rse_contract" } }) as unknown as SupabaseClient;
  }
  return _contract;
}
