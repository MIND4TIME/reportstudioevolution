import { db } from "@/lib/db";
import { passwordCerta } from "@/lib/sessao";

// Passwords das duas portas (app, Definições). Mudadas na app ficam em report_passwords (hash
// PBKDF2, db/011); enquanto não houver linha, vale a variável de ambiente. A "chave" de cada porta
// assina os cookies (lib/sessao) — muda quando a password muda, o que termina as sessões abertas.

export type Porta = "app" | "definicoes";
const ENV: Record<Porta, string> = { app: "APP_PASSWORD", definicoes: "DEFINICOES_PASSWORD" };
const ITERACOES = 100_000;
const CACHE_MS = 10_000; // o proxy corre em cada pedido: não ir à base sempre

const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");

async function pbkdf2(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: ITERACOES }, key, 256);
  return hex(bits);
}

let cache: { em: number; linhas: Map<Porta, { salt: string; hash: string }> } | null = null;

async function linhas(fresco = false): Promise<Map<Porta, { salt: string; hash: string }>> {
  if (!fresco && cache && Date.now() - cache.em < CACHE_MS) return cache.linhas;
  const rows = (await db()`select porta, salt, hash from report_passwords`) as { porta: Porta; salt: string; hash: string }[];
  cache = { em: Date.now(), linhas: new Map(rows.map((r) => [r.porta, { salt: r.salt, hash: r.hash }])) };
  return cache.linhas;
}

/**
 * Chave que assina os cookies da porta; null = sem password nenhuma (só em local).
 * fresco = ignora a cache (o proxy usa-o antes de recusar um cookie: a password pode ter acabado
 * de mudar noutra instância).
 */
export async function chaveDaPorta(porta: Porta, fresco = false): Promise<string | null> {
  const l = (await linhas(fresco)).get(porta);
  if (l) return `db:${l.hash}`;
  return process.env[ENV[porta]] || null;
}

export async function verificarPassword(porta: Porta, tentativa: string): Promise<boolean> {
  const l = (await linhas()).get(porta);
  if (l) return passwordCerta(await pbkdf2(tentativa, l.salt), l.hash);
  const env = process.env[ENV[porta]];
  return !!env && passwordCerta(tentativa, env);
}

export async function mudarPassword(porta: Porta, nova: string): Promise<void> {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await pbkdf2(nova, salt);
  await db()`
    insert into report_passwords (porta, salt, hash) values (${porta}, ${salt}, ${hash})
    on conflict (porta) do update set salt = excluded.salt, hash = excluded.hash, updated_at = now()
  `;
  cache = null;
}

export async function passwordsMudadas(): Promise<{ porta: Porta; updatedAt: string }[]> {
  return (await db()`select porta, updated_at as "updatedAt" from report_passwords`) as { porta: Porta; updatedAt: string }[];
}
