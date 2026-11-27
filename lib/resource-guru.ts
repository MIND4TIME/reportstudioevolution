// Cliente Resource Guru (OAuth2) do ReportStudio — app OAuth própria, tokens em rg_tokens (Neon).
// Só leitura: clientes, projetos, recursos e bookings. Lógica de matching portada da m4t-op
// (lib/resourceGuru.ts: SIGLA_OVERRIDES, findRgClientId). Docs:
// https://github.com/resourceguru/api-docs/blob/master/sections/authentication.md

import { db } from "./db";

const API_BASE = `https://api.resourceguruapp.com/v1/${process.env.RESOURCE_GURU_ACCOUNT ?? "mind4time"}`;
const AUTH_URL = "https://api.resourceguruapp.com/oauth/authorize";
const TOKEN_URL = "https://api.resourceguruapp.com/oauth/token";
const MARGEM_MS = 5 * 60 * 1000;

import type { RgBooking, RgClient, RgProject, RgResource } from "./rg-sugestao";
export type { RgBooking, RgClient, RgProject, RgResource } from "./rg-sugestao";
export { encontrarCliente, sugerirFormadores, sugerirFormadoresTurma, type Sugestao, type TurmaAlvo, type Candidato } from "./rg-sugestao";

export class RgSemLigacao extends Error {}

function oauthEnv() {
  const clientId = process.env.RESOURCE_GURU_CLIENT_ID;
  const clientSecret = process.env.RESOURCE_GURU_CLIENT_SECRET;
  const redirectUri = process.env.RESOURCE_GURU_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) throw new RgSemLigacao("RESOURCE_GURU_CLIENT_ID/SECRET/REDIRECT_URI em falta.");
  return { clientId, clientSecret, redirectUri };
}

export function urlAutorizacao(): string {
  const { clientId, redirectUri } = oauthEnv();
  const url = new URL(AUTH_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  return url.toString();
}

interface TokenResp {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

async function pedirToken(params: Record<string, string>): Promise<TokenResp> {
  const { clientId, clientSecret, redirectUri } = oauthEnv();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, ...params }),
  });
  if (!res.ok) throw new Error(`Resource Guru /oauth/token → HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<TokenResp>;
}

async function guardarTokens(t: TokenResp) {
  const expira = new Date(Date.now() + t.expires_in * 1000).toISOString();
  await db()`
    insert into rg_tokens (id, access_token, refresh_token, expires_at, updated_at)
    values (1, ${t.access_token}, ${t.refresh_token}, ${expira}, now())
    on conflict (id) do update set access_token = excluded.access_token, refresh_token = excluded.refresh_token,
      expires_at = excluded.expires_at, updated_at = now()
  `;
}

export async function trocarCodigo(code: string) {
  await guardarTokens(await pedirToken({ grant_type: "authorization_code", code }));
}

export async function estadoLigacao(): Promise<{ ligado: boolean; expira: string | null }> {
  const [row] = (await db()`select expires_at from rg_tokens where id = 1`) as { expires_at: string }[];
  return { ligado: Boolean(row), expira: row?.expires_at ?? null };
}

async function tokenValido(): Promise<string> {
  const [row] = (await db()`select access_token, refresh_token, expires_at from rg_tokens where id = 1`) as {
    access_token: string;
    refresh_token: string;
    expires_at: string;
  }[];
  if (!row) throw new RgSemLigacao("Resource Guru ainda não ligado.");
  if (new Date(row.expires_at).getTime() - Date.now() > MARGEM_MS) return row.access_token;
  const t = await pedirToken({ grant_type: "refresh_token", refresh_token: row.refresh_token });
  await guardarTokens(t);
  return t.access_token;
}

async function rg<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${API_BASE}${path}`);
  url.searchParams.set("limit", "0");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${await tokenValido()}` } });
  if (res.status === 401) throw new RgSemLigacao("Token do Resource Guru recusado — ligar de novo.");
  if (!res.ok) throw new Error(`Resource Guru ${path} → HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export const rgClients = () => rg<RgClient[]>("/clients", { include_archived: "1" });
export const rgProjects = () => rg<RgProject[]>("/projects", { include_archived: "1" });
export const rgResources = () => rg<RgResource[]>("/resources", { include_archived: "1" });
export const rgBookings = (inicio: string, fim: string) => rg<RgBooking[]>("/bookings", { start_date: inicio, end_date: fim });

