import { NextResponse, type NextRequest } from "next/server";

// Password à porta de tudo (páginas e APIs) — a app mostra respostas de clientes e escreve na
// base própria, e não tem utilizadores (uso interno M4T). HTTP Basic: o browser pede uma vez.
// Falha fechada: em produção, sem APP_PASSWORD definida, ninguém entra. Em local (next dev)
// sem APP_PASSWORD fica aberto, como antes.

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function proxy(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return new NextResponse("APP_PASSWORD não configurada.", { status: 503 });
  }

  const header = req.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    const decoded = atob(header.slice(6));
    const pass = decoded.slice(decoded.indexOf(":") + 1);
    if (iguais(pass, password)) return NextResponse.next();
  }
  return new NextResponse("Autenticação necessária.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="ReportStudio M4T", charset="UTF-8"' },
  });
}

export const config = {
  // Tudo menos os ficheiros estáticos do Next.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
