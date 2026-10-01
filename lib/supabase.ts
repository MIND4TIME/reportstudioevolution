import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Cliente Supabase canónico M4T. Lazy singleton (browser/anon) + cliente admin
// server-only (service_role, bypassa RLS). Importar `supabase` para uso normal.

let _supabase: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!_supabase) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("Supabase env vars not set. Copy .env.local.example to .env.local and fill in your credentials.");
    _supabase = createClient(url, key);
  }
  return _supabase;
}

/** Server-only admin client (service_role key) — bypasses RLS. Nunca usar no browser. */
let _supabaseAdmin: SupabaseClient | null = null;
export function getSupabaseAdmin(): SupabaseClient {
  if (!_supabaseAdmin) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("Supabase env vars not set.");
    _supabaseAdmin = createClient(url, key, { auth: { persistSession: false } });
  }
  return _supabaseAdmin;
}

/** Açúcar: `import { supabase } from "@/lib/supabase"` — Proxy sobre getSupabase(). */
export const supabase = new Proxy({} as SupabaseClient, {
  get(_, prop) {
    return (getSupabase() as unknown as Record<string, unknown>)[prop as string];
  },
});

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
