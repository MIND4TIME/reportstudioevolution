import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_DEFINICOES, COOKIE_SESSAO, tokenValido } from "@/lib/sessao";
import { chaveDaPorta, type Porta } from "@/lib/passwords";

// Ecrã de entrada com password à porta de tudo (páginas e APIs) — a app mostra respostas de
// clientes e escreve na base própria, e não tem utilizadores (uso interno M4T).
// Sem sessão: páginas → /entrar; APIs → 401. Falha fechada: em produção sem APP_PASSWORD
// ninguém entra. Em local (next dev) sem APP_PASSWORD fica aberto, como antes.
// Segunda porta: as Definições têm password própria (DEFINICOES_PASSWORD) → /entrar-definicoes.
// As duas mudam-se em Definições → Passwords (report_passwords); sem isso vale a variável de ambiente.

const LIVRES = ["/entrar", "/api/entrar", "/report/logo-verde.png"];
// A Curadoria (e o que só ela usa: ler o Tally à mão, ligar o Resource Guru) também — não é para
// toda a gente que entra na app. O cron diário continua a passar pelo CRON_SECRET, em cima.
const DEFINICOES = ["/definicoes", "/curadoria", "/api/curadoria", "/api/ingest", "/api/auth/resourceguru", "/api/formadores", "/api/definicoes"];

function semSessao(req: NextRequest, destino: string) {
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sessão necessária." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = destino;
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

/** Cookie válido com a chave em cache; se não, relê a base (a password pode ter acabado de mudar). */
async function valido(token: string | undefined, porta: Porta, chave: string): Promise<boolean> {
  if (!token) return false;
  if (await tokenValido(token, chave)) return true;
  const fresca = await chaveDaPorta(porta, true).catch(() => null);
  return !!fresca && fresca !== chave && (await tokenValido(token, fresca));
}

/** Comparação em tempo (quase) constante — o Edge runtime não tem timingSafeEqual. */
function tokenIgual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (LIVRES.includes(pathname)) return NextResponse.next();
  // Cron diário da Vercel (não tem sessão): só a ingestão do Tally, só com o CRON_SECRET.
  const cron = process.env.CRON_SECRET;
  if (cron && pathname === "/api/ingest/tally" && req.headers.get("authorization") === `Bearer ${cron}`) return NextResponse.next();

  // QUALIS (Apps Script, sem sessão): só esta rota, só com o seu token; a rota volta a validá-lo.
  // Sem RSE_QUALIS_TOKEN não passa nada (falha fechada).
  const qualis = process.env.RSE_QUALIS_TOKEN;
  if (qualis && pathname === "/api/qualis/medias" && tokenIgual(req.headers.get("authorization") ?? "", `Bearer ${qualis}`)) {
    return NextResponse.next();
  }

  // 1.ª porta: a app.
  let password: string | null, pwDef: string | null;
  try {
    [password, pwDef] = await Promise.all([chaveDaPorta("app"), chaveDaPorta("definicoes")]);
  } catch {
    return new NextResponse("Base indisponível — não dá para validar a sessão.", { status: 503 }); // falha fechada
  }
  if (password) {
    if (!(await valido(req.cookies.get(COOKIE_SESSAO)?.value, "app", password))) return semSessao(req, "/entrar");
  } else if (process.env.NODE_ENV === "production") {
    return new NextResponse("APP_PASSWORD não configurada.", { status: 503 });
  }

  // 2.ª porta: as Definições.
  if (DEFINICOES.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    if (pwDef) {
      if (!(await valido(req.cookies.get(COOKIE_DEFINICOES)?.value, "definicoes", pwDef))) return semSessao(req, "/entrar-definicoes");
    } else if (process.env.NODE_ENV === "production") {
      return new NextResponse("DEFINICOES_PASSWORD não configurada.", { status: 503 });
    }
  }
  return NextResponse.next();
}

export const config = {
  // Tudo menos os ficheiros estáticos do Next.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
