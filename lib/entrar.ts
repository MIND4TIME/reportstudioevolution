import { NextRequest, NextResponse } from "next/server";
import { COOKIE_DEFINICOES, COOKIE_SESSAO, DURACAO_SESSAO_S, criarToken } from "@/lib/sessao";
import { chaveDaPorta, verificarPassword, type Porta } from "@/lib/passwords";

export const COOKIE: Record<Porta, string> = { app: COOKIE_SESSAO, definicoes: COOKIE_DEFINICOES };

/** Põe na resposta o cookie de sessão da porta, assinado com a chave atual. */
export async function definirCookie(res: NextResponse, porta: Porta): Promise<NextResponse> {
  const chave = await chaveDaPorta(porta);
  if (!chave) return res;
  res.cookies.set(COOKIE[porta], await criarToken(chave), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_SESSAO_S,
  });
  return res;
}

/** POST { password } → cookie da porta (30 dias). */
export async function entrar(req: NextRequest, porta: Porta): Promise<NextResponse> {
  if (!(await chaveDaPorta(porta))) return NextResponse.json({ ok: true }); // local sem password: aberto
  const body = (await req.json().catch(() => null)) as { password?: string } | null;
  if (!(await verificarPassword(porta, body?.password ?? ""))) {
    await new Promise((r) => setTimeout(r, 700)); // trava tentativas em série
    return NextResponse.json({ error: "Password errada." }, { status: 401 });
  }
  return definirCookie(NextResponse.json({ ok: true }), porta);
}
