// Sessão do ecrã de entrada: cookie assinado (HMAC-SHA256) com a data de expiração, chave =
// APP_PASSWORD. Mudar a password invalida todas as sessões. Web Crypto — corre no proxy e nas rotas.

export const COOKIE_SESSAO = "rs_sessao";
/** Segunda porta: as Definições do relatório têm password própria (DEFINICOES_PASSWORD). */
export const COOKIE_DEFINICOES = "rs_definicoes";
export const DURACAO_SESSAO_S = 30 * 24 * 60 * 60; // 30 dias

async function hmac(chave: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function criarToken(password: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + DURACAO_SESSAO_S;
  return `${exp}.${await hmac(password, String(exp))}`;
}

export async function tokenValido(token: string | undefined, password: string): Promise<boolean> {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return iguais(sig, await hmac(password, exp));
}

export function passwordCerta(tentativa: string, password: string): boolean {
  return iguais(tentativa, password);
}
