"use client";

// Relatório de UM programa (sigla + programa + turmas). Todo o deck — páginas, edição, gravação
// e export — vive em components/report/ProgramaDeck.tsx, partilhado com o relatório combinado
// (/relatorio/combinado, ADR 0003).

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ProgramaDeck from "@/components/report/ProgramaDeck";

function RelatorioConteudo() {
  const params = useSearchParams();
  return <ProgramaDeck sigla={params.get("sigla")} programa={params.get("programa")} turmas={params.getAll("turma")} />;
}

export default function RelatorioPage() {
  return (
    <main className="min-h-screen bg-neutral-700">
      <Suspense fallback={<p className="text-sm text-gray-300 text-center pt-8">A carregar…</p>}>
        <RelatorioConteudo />
      </Suspense>
    </main>
  );
}
