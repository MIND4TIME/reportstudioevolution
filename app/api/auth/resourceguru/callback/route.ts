import { NextRequest, NextResponse } from "next/server";
import { trocarCodigo } from "@/lib/resource-guru";

// Volta do login OAuth do Resource Guru: troca o código por tokens (rg_tokens, Neon) e volta
// ao /curadoria com o resultado.
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const destino = new URL("/curadoria", req.url);
  if (!code) {
    destino.searchParams.set("rg", "erro");
    destino.searchParams.set("msg", req.nextUrl.searchParams.get("error") ?? "sem código");
    return NextResponse.redirect(destino);
  }
  try {
    await trocarCodigo(code);
    destino.searchParams.set("rg", "ligado");
  } catch (e: unknown) {
    destino.searchParams.set("rg", "erro");
    destino.searchParams.set("msg", (e as Error).message.slice(0, 200));
  }
  return NextResponse.redirect(destino);
}
