import { NextResponse } from "next/server";
import { estadoLigacao } from "@/lib/resource-guru";

// Estado da ligação ao Resource Guru (para o /curadoria): ligado e até quando vale o token.
export async function GET() {
  try {
    const configurado = Boolean(process.env.RESOURCE_GURU_CLIENT_ID && process.env.RESOURCE_GURU_CLIENT_SECRET);
    return NextResponse.json({ configurado, ...(await estadoLigacao()) });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
