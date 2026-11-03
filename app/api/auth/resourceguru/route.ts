import { NextResponse } from "next/server";
import { urlAutorizacao } from "@/lib/resource-guru";

// Ligar ao Resource Guru: redireciona para o login OAuth do RG (volta ao /callback).
export async function GET() {
  try {
    return NextResponse.redirect(urlAutorizacao());
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
