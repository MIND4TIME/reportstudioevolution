import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, tokenValido } from "@/lib/sessao";

// Ecrã de entrada com password à porta de tudo (páginas e APIs) — a app mostra respostas de
// clientes e escreve na base própria, e não tem utilizadores (uso interno M4T).
// Sem sessão: páginas → /entrar; APIs → 401. Falha fechada: em produção sem APP_PASSWORD
// ninguém entra. Em local (next dev) sem APP_PASSWORD fica aberto, como antes.

const LIVRES = ["/entrar", "/api/entrar", "/report/logo-verde.png"];

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (LIVRES.includes(pathname)) return NextResponse.next();
  // Cron diário da Vercel (não tem sessão): só a ingestão do Tally, só com o CRON_SECRET.
  const cron = process.env.CRON_SECRET;
  if (cron && pathname === "/api/ingest/tally" && req.headers.get("authorization") === `Bearer ${cron}`) return NextResponse.next();

  const password = process.env.APP_PASSWORD;
  if (!password) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return new NextResponse("APP_PASSWORD não configurada.", { status: 503 });
  }

  if (await tokenValido(req.cookies.get(COOKIE_SESSAO)?.value, password)) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sessão necessária." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/entrar";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Tudo menos os ficheiros estáticos do Next.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
