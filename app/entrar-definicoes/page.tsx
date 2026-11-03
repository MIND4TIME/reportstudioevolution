"use client";

// Password das Definições — segunda porta, por cima da sessão da app. Fica 30 dias neste browser.

import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { BRAND } from "@/lib/brand";
import BotaoInicio from "@/components/BotaoInicio";

function Formulario() {
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aEntrar, setAEntrar] = useState(false);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setAEntrar(true);
    setErro(null);
    const r = await fetch("/api/entrar-definicoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }).then((res) => res.json());
    if (r.error) {
      setErro(r.error);
      setAEntrar(false);
      return;
    }
    const next = params.get("next");
    window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/definicoes";
  }

  return (
    <form onSubmit={entrar} className="w-full max-w-sm bg-white rounded-2xl border border-gray-200 shadow-sm p-8 space-y-5">
      <div className="text-center">
        <h1 className="text-lg font-bold" style={{ color: BRAND.teal }}>Definições do relatório</h1>
        <p className="text-sm text-gray-500">Área protegida — introduz a password das Definições.</p>
      </div>
      <input
        type="password"
        autoFocus
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password das Definições"
        className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm"
      />
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <button
        type="submit"
        disabled={aEntrar || !password}
        className="w-full py-2.5 rounded-lg text-white text-sm font-semibold transition hover:opacity-90 disabled:opacity-50"
        style={{ background: BRAND.teal }}
      >
        {aEntrar ? "A entrar…" : "Entrar"}
      </button>
      <div className="flex justify-center">
        <BotaoInicio />
      </div>
    </form>
  );
}

export default function EntrarDefinicoesPage() {
  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <Suspense>
        <Formulario />
      </Suspense>
    </main>
  );
}
