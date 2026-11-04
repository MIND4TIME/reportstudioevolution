import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_DEFINICOES, COOKIE_SESSAO, tokenValido } from "@/lib/sessao";

// Ecrã de entrada com password à porta de tudo (páginas e APIs) — a app mostra respostas de
// clientes e escreve na base própria, e não tem utilizadores (uso interno M4T).
// Sem sessão: páginas → /entrar; APIs → 401. Falha fechada: em produção sem APP_PASSWORD
// ninguém entra. Em local (next dev) sem APP_PASSWORD fica aberto, como antes.
// Segunda porta: as Definições têm password própria (DEFINICOES_PASSWORD) → /entrar-definicoes.

const LIVRES = ["/entrar", "/api/entrar", "/report/logo-verde.png"];
// A Curadoria (e o que só ela usa: ler o Tally à mão, ligar o Resource Guru) também — não é para
// toda a gente que entra na app. O cron diário continua a passar pelo CRON_SECRET, em cima.
const DEFINICOES = ["/definicoes", "/curadoria", "/api/curadoria", "/api/ingest", "/api/auth/resourceguru", "/api/formadores"];

function semSessao(req: NextRequest, destino: string) {
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sessão necessária." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = destino;
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (LIVRES.includes(pathname)) return NextResponse.next();
  // Cron diário da Vercel (não tem sessão): só a ingestão do Tally, só com o CRON_SECRET.
  const cron = process.env.CRON_SECRET;
  if (cron && pathname === "/api/ingest/tally" && req.headers.get("authorization") === `Bearer ${cron}`) return NextResponse.next();

  // 1.ª porta: a app.
  const password = process.env.APP_PASSWORD;
  if (password) {
    if (!(await tokenValido(req.cookies.get(COOKIE_SESSAO)?.value, password))) return semSessao(req, "/entrar");
  } else if (process.env.NODE_ENV === "production") {
    return new NextResponse("APP_PASSWORD não configurada.", { status: 503 });
  }

  // 2.ª porta: as Definições.
  if (DEFINICOES.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    const pwDef = process.env.DEFINICOES_PASSWORD;
    if (pwDef) {
      if (!(await tokenValido(req.cookies.get(COOKIE_DEFINICOES)?.value, pwDef))) return semSessao(req, "/entrar-definicoes");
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
