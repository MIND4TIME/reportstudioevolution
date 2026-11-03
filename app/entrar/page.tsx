"use client";

// Ecrã de entrada — password única da equipa (APP_PASSWORD). A sessão dura 30 dias neste browser.

/* eslint-disable @next/next/no-img-element */

import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { BRAND } from "@/lib/brand";

function Formulario() {
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aEntrar, setAEntrar] = useState(false);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setAEntrar(true);
    setErro(null);
    const r = await fetch("/api/entrar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }).then((res) => res.json());
    if (r.error) {
      setErro(r.error);
      setAEntrar(false);
      return;
    }
    // Só caminhos internos — nunca redirecionar para fora.
    const next = params.get("next");
    window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  }

  return (
    <form onSubmit={entrar} className="w-full max-w-sm bg-white rounded-2xl border border-gray-200 shadow-sm p-8 space-y-5">
      <img src="/report/logo-verde.png" alt="MIND4TIME" className="h-12 mx-auto" />
      <div className="text-center">
        <h1 className="text-lg font-bold" style={{ color: BRAND.teal }}>ReportStudio</h1>
        <p className="text-sm text-gray-500">Relatórios de formação — acesso interno</p>
      </div>
      <input
        type="password"
        autoFocus
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password"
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
    </form>
  );
}

export default function EntrarPage() {
  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <Suspense>
        <Formulario />
      </Suspense>
    </main>
  );
}
