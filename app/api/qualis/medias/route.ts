import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { aplicarRegrasQualis, regrasQualis, turmasQualis } from "@/lib/qualis";

// QUALIS — rota só de leitura para o Apps Script (UrlFetchApp) da folha "Cursos Todos".
// Devolve, por turma, as notas de Formador e Recomendaria (1–5), já com:
//   - a curadoria das respostas (atribuições e regras de ?client=), e
//   - as regras da /curadoria/qualis (juntar/renomear, excluir, valores fixos, turmas manuais).
// Só números e a chave da turma: nunca emails, nomes de formandos nem texto livre.
//
// Auth: header `Authorization: Bearer <RSE_QUALIS_TOKEN>`. Sem a variável definida a rota
// fica fechada (401 sempre).
//
// Resposta: { geradoEm, excluidas: string[], renomeadas: { antigo: novo }, turmas: [{ ident, primeira, submissoes, nps: number[],
//   formador: number[], porFormador: { "Nome Apelido": number[] }, manual, fixo: {nps, formador} | null,
//   quem, juntou: string[] }] }

export const dynamic = "force-dynamic";

function isAuthorized(req: NextRequest): boolean {
  const token = process.env.RSE_QUALIS_TOKEN;
  if (!token) return false;
  const sent = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(sent);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const [turmas, regras] = await Promise.all([turmasQualis(), regrasQualis()]);
    const final = aplicarRegrasQualis(turmas, regras);
    return NextResponse.json({ geradoEm: new Date().toISOString(), ...final });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
