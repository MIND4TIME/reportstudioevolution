import { NextRequest } from "next/server";
import { entrar } from "@/lib/entrar";

// Password das Definições — segunda porta, por cima da sessão da app. POST { password } → cookie rs_definicoes (30 dias).
export const POST = (req: NextRequest) => entrar(req, "definicoes");
