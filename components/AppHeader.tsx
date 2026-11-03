"use client";

// Barra do topo de todas as páginas: logótipo MIND4TIME à esquerda (leva ao início), separadores
// e "Sair" à direita. Não aparece nos ecrãs de password.

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND } from "@/lib/brand";

const SEPARADORES = [
  { href: "/", nome: "Relatórios", ativo: (p: string) => p === "/" || p.startsWith("/relatorio") },
  { href: "/curadoria", nome: "Curadoria", ativo: (p: string) => p === "/curadoria" },
  { href: "/definicoes", nome: "Definições", ativo: (p: string) => p.startsWith("/definicoes") || p.startsWith("/curadoria/relatorio") },
];

export default function AppHeader() {
  const pathname = usePathname();
  if (pathname === "/entrar") return null; // ecrã de entrada na app (sem sessão)

  async function sair() {
    await fetch("/api/entrar", { method: "DELETE" });
    window.location.href = "/entrar";
  }

  return (
    <header className="bg-white border-b border-gray-200">
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-8 min-w-0">
          <Link href="/" aria-label="Início" className="shrink-0">
            <img src="/report/logo-verde.png" alt="MIND4TIME" className="h-8 w-auto" />
          </Link>
          <nav className="flex items-center gap-1">
            {SEPARADORES.map((s) => {
              const ativo = s.ativo(pathname);
              return (
                <Link
                  key={s.href}
                  href={s.href}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${ativo ? "" : "text-gray-500 hover:text-gray-800 hover:bg-gray-50"}`}
                  style={ativo ? { color: BRAND.teal, background: `${BRAND.teal}14` } : undefined}
                >
                  {s.nome}
                </Link>
              );
            })}
          </nav>
        </div>
        <button onClick={sair} className="text-sm text-gray-400 hover:text-gray-700">
          Sair
        </button>
      </div>
    </header>
  );
}
