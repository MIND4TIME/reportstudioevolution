import { NextRequest, NextResponse } from "next/server";
import { COOKIE_SESSAO, DURACAO_SESSAO_S, criarToken, passwordCerta } from "@/lib/sessao";

// POST { password } → cookie de sessão (30 dias). DELETE → sair.

export async function POST(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.json({ ok: true }); // local sem password: aberto
  const body = (await req.json().catch(() => null)) as { password?: string } | null;
  if (!passwordCerta(body?.password ?? "", password)) {
    await new Promise((r) => setTimeout(r, 700)); // trava tentativas em série
    return NextResponse.json({ error: "Password errada." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_SESSAO, await criarToken(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_SESSAO_S,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE_SESSAO);
  return res;
}
