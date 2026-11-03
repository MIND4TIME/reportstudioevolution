import { NextRequest, NextResponse } from "next/server";
import { COOKIE_DEFINICOES, DURACAO_SESSAO_S, criarToken, passwordCerta } from "@/lib/sessao";

// Password das Definições (DEFINICOES_PASSWORD) — segunda porta, por cima da sessão da app.
// POST { password } → cookie rs_definicoes (30 dias).

export async function POST(req: NextRequest) {
  const password = process.env.DEFINICOES_PASSWORD;
  if (!password) return NextResponse.json({ ok: true }); // local sem password: aberto
  const body = (await req.json().catch(() => null)) as { password?: string } | null;
  if (!passwordCerta(body?.password ?? "", password)) {
    await new Promise((r) => setTimeout(r, 700));
    return NextResponse.json({ error: "Password errada." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_DEFINICOES, await criarToken(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_SESSAO_S,
  });
  return res;
}
