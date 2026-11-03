"use client";

// Editor da curadoria do relatório, por programa: título/subtítulo do banner, "locked" (só as
// perguntas abertas escolhidas), omitir gráficos de assessment, que perguntas abertas aparecem e
// os rótulos curtos/ordem das perguntas numéricas. Grava nas tabelas report_* da base própria.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BRAND } from "@/lib/brand";

interface Pergunta {
  tipo: "assessment" | "evaluation";
  question: string;
  numerica: boolean;
  respostas: number;
  curada: boolean;
  curadaGeral: boolean;
  rotulo: string | null;
  ordem: number | null;
  oculta: boolean;
}

interface Config {
  titulo: string | null;
  subtitulo: string | null;
  locked: boolean;
  skip_assessment_charts: boolean;
}

const post = (body: object) =>
  fetch("/api/curadoria/relatorio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

export default function CuradoriaRelatorioPage() {
  const [programas, setProgramas] = useState<string[]>([]);
  const [programa, setPrograma] = useState<string>("");
  const [config, setConfig] = useState<Config>({ titulo: "", subtitulo: "", locked: false, skip_assessment_charts: false });
  const [perguntas, setPerguntas] = useState<Pergunta[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/curadoria/relatorio")
      .then((r) => r.json())
      .then((d) => setProgramas(d.programas ?? []));
  }, []);

  const carregar = useCallback((p: string) => {
    if (!p) return;
    fetch(`/api/curadoria/relatorio?programa=${encodeURIComponent(p)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) return setAviso(d.error);
        setConfig(d.config ?? { titulo: "", subtitulo: "", locked: false, skip_assessment_charts: false });
        setPerguntas(d.perguntas ?? []);
      });
  }, []);

  async function guardarConfig() {
    const r = await post({ acao: "config", programa, ...config });
    setAviso(r.error ?? "Programa guardado.");
  }

  async function toggleTexto(p: Pergunta) {
    const r = await post({ acao: "texto", programa, tipo: p.tipo, question: p.question, mostrar: !p.curada });
    if (r.error) return setAviso(r.error);
    setPerguntas((ps) => ps.map((x) => (x === p ? { ...x, curada: !x.curada } : x)));
  }

  async function toggleVisivel(p: Pergunta) {
    const r = await post({ acao: "visivel", programa, question: p.question, mostrar: p.oculta });
    if (r.error) return setAviso(r.error);
    setPerguntas((ps) => ps.map((x) => (x.question === p.question ? { ...x, oculta: !x.oculta } : x)));
  }

  async function guardarRotulo(p: Pergunta, label: string, ordem: string) {
    const n = ordem.trim() === "" ? null : Number(ordem);
    const r = await post({ acao: "rotulo", question: p.question, label, ordem: Number.isFinite(n) ? n : null });
    if (r.error) return setAviso(r.error);
    setPerguntas((ps) => ps.map((x) => (x.question === p.question ? { ...x, rotulo: label.trim() || null, ordem: n } : x)));
  }

  const abertas = perguntas.filter((p) => !p.numerica);
  const numericas = perguntas.filter((p) => p.numerica);
  const input = "w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm";

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-5xl mx-auto space-y-5">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: BRAND.teal }}>Definições do relatório</h1>
            <p className="text-sm text-gray-500">
              Que perguntas passam para o report, por programa. Num relatório concreto, qualquer pergunta escondida aqui pode ser mostrada como exceção.
            </p>
          </div>
          <div className="flex gap-4 text-sm whitespace-nowrap">
            <Link href="/curadoria" className="text-gray-400 hover:text-gray-600">Curadoria</Link>
            <Link href="/" className="text-gray-400 hover:text-gray-600">← seletor</Link>
          </div>
        </header>

        <section className="bg-white rounded-xl shadow-sm p-4 flex items-center gap-3">
          <span className="text-sm text-gray-600">Programa</span>
          <select
            value={programa}
            onChange={(e) => {
              setPrograma(e.target.value);
              setAviso(null);
              carregar(e.target.value);
            }}
            className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
          >
            <option value="">— escolher —</option>
            {programas.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          {aviso && <span className="text-xs" style={{ color: BRAND.teal }}>{aviso}</span>}
        </section>

        {programa && (
          <>
            <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>Banner e regras</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-gray-500">
                  Título
                  <input className={input} value={config.titulo ?? ""} onChange={(e) => setConfig({ ...config, titulo: e.target.value })} placeholder={programa} />
                </label>
                <label className="text-xs text-gray-500">
                  Subtítulo
                  <input className={input} value={config.subtitulo ?? ""} onChange={(e) => setConfig({ ...config, subtitulo: e.target.value })} />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={config.locked} onChange={(e) => setConfig({ ...config, locked: e.target.checked })} />
                Só mostrar as perguntas abertas escolhidas em baixo (sem isto, aparecem todas)
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={config.skip_assessment_charts} onChange={(e) => setConfig({ ...config, skip_assessment_charts: e.target.checked })} />
                Omitir os gráficos de assessment
              </label>
              <button onClick={guardarConfig} className="px-3 py-1.5 rounded-lg text-white text-sm font-medium" style={{ background: BRAND.teal }}>
                Guardar
              </button>
            </section>

            <section className="bg-white rounded-xl shadow-sm p-4 space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>Perguntas abertas</h2>
              <p className="text-xs text-gray-500">
                Marcadas = aparecem no relatório{config.locked ? "" : " (só conta quando a regra “só as escolhidas” está ligada)"}. As “gerais” valem para todos os programas.
              </p>
              {abertas.length === 0 && <p className="text-xs text-gray-400">Sem perguntas abertas nos dados.</p>}
              <ul className="divide-y divide-gray-100">
                {abertas.map((p) => (
                  <li key={p.tipo + p.question} className="flex items-start gap-3 py-2">
                    <input type="checkbox" className="mt-1" checked={p.curada} disabled={p.curadaGeral} onChange={() => toggleTexto(p)} />
                    <div className="min-w-0">
                      <div className="text-sm text-gray-800">{p.question}</div>
                      <div className="text-xs text-gray-400">
                        {p.tipo} · {p.respostas} respostas{p.curadaGeral ? " · geral" : ""}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-white rounded-xl shadow-sm p-4 space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>Perguntas dos gráficos</h2>
              <p className="text-xs text-gray-500">Desmarcar “No gráfico” tira a pergunta dos gráficos deste programa. Rótulo curto e ordem gravam ao sair do campo.</p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-400 uppercase tracking-wide">
                    <th className="py-1 pr-2 w-20">No gráfico</th>
                    <th className="py-1 pr-3">Pergunta</th>
                    <th className="py-1 pr-3 w-48">Rótulo</th>
                    <th className="py-1 w-20">Ordem</th>
                  </tr>
                </thead>
                <tbody>
                  {numericas.map((p) => (
                    <LinhaRotulo key={p.tipo + p.question} p={p} onGuardar={guardarRotulo} onVisivel={toggleVisivel} />
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function LinhaRotulo({
  p,
  onGuardar,
  onVisivel,
}: {
  p: Pergunta;
  onGuardar: (p: Pergunta, label: string, ordem: string) => void;
  onVisivel: (p: Pergunta) => void;
}) {
  const [label, setLabel] = useState(p.rotulo ?? "");
  const [ordem, setOrdem] = useState(p.ordem?.toString() ?? "");
  const guardar = () => {
    if (label !== (p.rotulo ?? "") || ordem !== (p.ordem?.toString() ?? "")) onGuardar(p, label, ordem);
  };
  return (
    <tr className={`border-t border-gray-100 align-top ${p.oculta ? "opacity-50" : ""}`}>
      <td className="py-1.5 pr-2">
        <input type="checkbox" checked={!p.oculta} onChange={() => onVisivel(p)} />
      </td>
      <td className="py-1.5 pr-3 text-gray-700">
        {p.question}
        <span className="text-xs text-gray-400"> · {p.tipo}</span>
      </td>
      <td className="py-1.5 pr-3">
        <input value={label} onChange={(e) => setLabel(e.target.value)} onBlur={guardar} className="w-full px-2 py-1 border border-gray-200 rounded text-sm" placeholder="(texto inteiro)" />
      </td>
      <td className="py-1.5">
        <input value={ordem} onChange={(e) => setOrdem(e.target.value)} onBlur={guardar} inputMode="numeric" className="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
      </td>
    </tr>
  );
}
