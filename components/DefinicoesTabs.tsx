"use client";

// Separadores das Definições. A Curadoria e o QUALIS vivem aqui (página própria, /curadoria) para ficar atrás
// da password das Definições — não é para toda a gente que entra na app.

import Link from "next/link";
import { BRAND } from "@/lib/brand";

export type SeparadorDefinicoes = "avaliacao" | "assessment" | "equivalencias" | "formadores" | "curadoria" | "qualis" | "passwords";

const ITENS: [SeparadorDefinicoes, string][] = [
  ["avaliacao", "Avaliação — geral"],
  ["assessment", "Assessment — por programa"],
  ["equivalencias", "Equivalências PT/EN"],
  ["formadores", "Formadores"],
  ["curadoria", "Curadoria"],
  ["qualis", "QUALIS"],
  ["passwords", "Passwords"],
];

const estilo = (ativo: boolean) =>
  ativo ? { background: BRAND.teal, color: "white", borderColor: BRAND.teal } : { borderColor: "#e5e7eb", color: "#4b5563", background: "white" };

/** Na página das Definições os separadores (menos a Curadoria) mudam o estado (onEscolher); fora dela são links. */
export default function DefinicoesTabs({ ativo, onEscolher }: { ativo: SeparadorDefinicoes; onEscolher?: (s: Exclude<SeparadorDefinicoes, "curadoria" | "qualis">) => void }) {
  return (
    <>
      {ITENS.map(([s, nome]) =>
        s !== "curadoria" && s !== "qualis" && onEscolher ? (
          <button key={s} onClick={() => onEscolher(s)} className="px-4 py-2 rounded-lg text-sm font-medium border" style={estilo(ativo === s)}>
            {nome}
          </button>
        ) : (
          <Link
            key={s}
            href={s === "curadoria" ? "/curadoria" : s === "qualis" ? "/curadoria/qualis" : `/definicoes?sep=${s}`}
            className="px-4 py-2 rounded-lg text-sm font-medium border"
            style={estilo(ativo === s)}
          >
            {nome}
          </Link>
        ),
      )}
    </>
  );
}
