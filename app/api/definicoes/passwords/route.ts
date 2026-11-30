import { NextRequest, NextResponse } from "next/server";
import { mudarPassword, passwordsMudadas, type Porta } from "@/lib/passwords";
import { definirCookie } from "@/lib/entrar";

// Definições → Passwords. Atrás da password das Definições (proxy). Mudar termina as sessões
// abertas dessa porta — menos a de quem mudou, que recebe já o cookie novo.

export async function GET() {
  try {
    return NextResponse.json({ mudadas: await passwordsMudadas() });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { porta, nova } = (await req.json()) as { porta?: Porta; nova?: string };
    if (porta !== "app" && porta !== "definicoes") return NextResponse.json({ error: "Porta inválida." }, { status: 400 });
    if (!nova || nova.length < 8) return NextResponse.json({ error: "A password tem de ter pelo menos 8 caracteres." }, { status: 400 });
    await mudarPassword(porta, nova);
    return definirCookie(NextResponse.json({ ok: true }), porta);
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
