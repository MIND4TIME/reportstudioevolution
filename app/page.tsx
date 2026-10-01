"use client";

// Seletor do relatório: sigla → programa → turmas (chips). Substitui o index.html do m4t-op —
// aqui o âmbito viaja na URL (querystring), não em localStorage, para o link ser partilhável.

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";

interface ScopeItem {
  sigla: string;
  programa: string;
  turma: string;
  periodo: string | null;
}

export default function Home() {
  const router = useRouter();
  const [scope, setScope] = useState<ScopeItem[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sigla, setSigla] = useState<string | null>(null);
  const [programa, setPrograma] = useState<string | null>(null);
  const [turmasSelecionadas, setTurmasSelecionadas] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/report/scope")
      .then((r) => r.json())
      .then((d) => (Array.isArray(d) ? setScope(d) : setErro(d.error ?? "Erro ao carregar âmbito.")))
      .catch(() => setErro("Erro ao carregar âmbito."));
  }, []);

  const siglas = useMemo(() => [...new Set((scope ?? []).map((s) => s.sigla))].sort(), [scope]);
  const programas = useMemo(
    () => [...new Set((scope ?? []).filter((s) => s.sigla === sigla).map((s) => s.programa))].sort(),
    [scope, sigla],
  );
  const turmas = useMemo(
    () =>
      (scope ?? [])
        .filter((s) => s.sigla === sigla && s.programa === programa)
        .map((s) => ({ turma: s.turma, periodo: s.periodo }))
        .sort((a, b) => a.turma.localeCompare(b.turma)),
    [scope, sigla, programa],
  );

  function escolherSigla(s: string) {
    setSigla(s);
    setPrograma(null);
    setTurmasSelecionadas([]);
  }

  function escolherPrograma(p: string) {
    setPrograma(p);
    setTurmasSelecionadas([]);
  }

  function toggleTurma(t: string) {
    setTurmasSelecionadas((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }

  function verRelatorio() {
    if (!sigla || !programa) return;
    const params = new URLSearchParams({ sigla, programa });
    turmasSelecionadas.forEach((t) => params.append("turma", t));
    router.push(`/relatorio?${params.toString()}`);
  }

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: BRAND.teal }}>ReportStudio</h1>
            <p className="text-sm text-gray-500">Escolhe cliente, programa e turmas para gerar o relatório.</p>
          </div>
          <Link href="/curadoria" className="text-sm text-gray-400 hover:text-gray-600 whitespace-nowrap">Curadoria →</Link>
        </header>

        {erro && <p className="text-red-500 text-sm">{erro}</p>}
        {!scope && !erro && <p className="text-sm text-gray-400">A carregar…</p>}

        {scope && (
          <>
            <section className="bg-white rounded-xl shadow-sm p-4">
              <h2 className="text-xs uppercase tracking-wide text-gray-500 mb-2">Cliente</h2>
              <div className="flex flex-wrap gap-2">
                {siglas.map((s) => (
                  <button
                    key={s}
                    onClick={() => escolherSigla(s)}
                    className={`px-3 py-1.5 rounded-full text-sm font-medium transition ${
                      sigla === s ? "text-white shadow-sm" : "text-gray-500 hover:bg-gray-100"
                    }`}
                    style={sigla === s ? { background: BRAND.teal } : { background: "#f4f4f5" }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </section>

            {sigla && (
              <section className="bg-white rounded-xl shadow-sm p-4">
                <h2 className="text-xs uppercase tracking-wide text-gray-500 mb-2">Programa</h2>
                <div className="flex flex-wrap gap-2">
                  {programas.map((p) => (
                    <button
                      key={p}
                      onClick={() => escolherPrograma(p)}
                      className={`px-3 py-1.5 rounded-full text-sm font-medium transition ${
                        programa === p ? "text-white shadow-sm" : "text-gray-500 hover:bg-gray-100"
                      }`}
                      style={programa === p ? { background: BRAND.teal } : { background: "#f4f4f5" }}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {sigla && programa && (
              <section className="bg-white rounded-xl shadow-sm p-4">
                <h2 className="text-xs uppercase tracking-wide text-gray-500 mb-2">
                  Turmas <span className="normal-case text-gray-400">(nenhuma selecionada = todas)</span>
                </h2>
                <div className="flex flex-wrap gap-2">
                  {turmas.map(({ turma, periodo }) => (
                    <button
                      key={turma}
                      onClick={() => toggleTurma(turma)}
                      className={`px-3 py-1.5 rounded-full text-sm font-medium transition ${
                        turmasSelecionadas.includes(turma) ? "text-white shadow-sm" : "text-gray-500 hover:bg-gray-100"
                      }`}
                      style={turmasSelecionadas.includes(turma) ? { background: BRAND.teal } : { background: "#f4f4f5" }}
                    >
                      {turma}
                      {periodo && <span className="opacity-70"> · {periodo}</span>}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <button
              onClick={verRelatorio}
              disabled={!sigla || !programa}
              className="px-4 py-2 rounded-xl text-white text-sm font-semibold transition hover:opacity-90 disabled:opacity-40"
              style={{ background: BRAND.teal }}
            >
              Ver Relatório
            </button>
          </>
        )}
      </div>
    </main>
  );
}
