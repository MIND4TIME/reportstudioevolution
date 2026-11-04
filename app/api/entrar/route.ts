import { NextRequest, NextResponse } from "next/server";
import { COOKIE_SESSAO } from "@/lib/sessao";
import { entrar } from "@/lib/entrar";

// POST { password } → cookie de sessão (30 dias). DELETE → sair.
export const POST = (req: NextRequest) => entrar(req, "app");

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE_SESSAO);
  return res;
}
