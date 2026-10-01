"use client";

// Ecrã de curadoria / correção pontual — um só mecanismo de "por resolver" (decisão 4 do
// ticket 03, decisão do 08): identificador sem sigla/programa/turma, e formador/datas que o
// contrato não derivou. Uso interno M4T, sem autenticação (CLAUDE.md: sem multi-tenant).

import { useEffect, useState } from "react";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import Modal from "@/components/Modal";

interface GrupoPorResolver {
  clientRaw: string;
  count: number;
  primeiraSubmissao: string | null;
  ultimaSubmissao: string | null;
}

interface IdentificadorData {
  grupos: GrupoPorResolver[];
  totalLinhas: number;
  siglasConhecidas: string[];
  programasConhecidos: string[];
}

interface TurmaFormador {
  sigla: string;
  programa: string;
  turma: string;
  formador: string | null;
  sessaoInicio: string | null;
  sessaoFim: string | null;
  fonte: "override" | "contrato" | "pendente";
}

function fmtData(d: string | null): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("pt-PT");
}

function FonteBadge({ fonte }: { fonte: TurmaFormador["fonte"] }) {
  const map = {
    contrato: { label: "confirmado", bg: "#e6f4f1", fg: BRAND.teal },
    override: { label: "corrigido à mão", bg: "#fdf0e0", fg: "#a3785f" },
    pendente: { label: "por confirmar", bg: "#fdeaea", fg: "#b54747" },
  } as const;
  const s = map[fonte];
  return (
    <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ background: s.bg, color: s.fg }}>
      {s.label}
    </span>
  );
}

function IdentificadorSection() {
  const [data, setData] = useState<IdentificadorData | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState<GrupoPorResolver | null>(null);
  const [sigla, setSigla] = useState("");
  const [programa, setPrograma] = useState("");
  const [turma, setTurma] = useState("");
  const [aGuardar, setAGuardar] = useState(false);

  function carregar() {
    fetch("/api/curadoria/identificador")
      .then((r) => r.json())
      .then((d) => (d.error ? setErro(d.error) : (setData(d), setErro(null))))
      .catch(() => setErro("Erro ao carregar."));
  }

  useEffect(carregar, []);

  function abrirEdicao(g: GrupoPorResolver) {
    setEditando(g);
    setSigla("");
    setPrograma("");
    setTurma("");
  }

  async function guardar() {
    if (!editando) return;
    setAGuardar(true);
    try {
      const r = await fetch("/api/curadoria/identificador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientRaw: editando.clientRaw, sigla, programa, turma }),
      });
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      setEditando(null);
      carregar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setAGuardar(false);
    }
  }

  return (
    <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
      <div className="flex items-center gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>Identificador por resolver</h2>
        {data && <span className="text-xs text-gray-400">{data.grupos.length} grupos · {data.totalLinhas} linhas</span>}
      </div>
      {erro && <p className="text-red-500 text-xs">{erro}</p>}
      {!data && !erro && <p className="text-xs text-gray-400">A carregar…</p>}
      {data && data.grupos.length === 0 && <p className="text-xs text-gray-400">Nada por resolver.</p>}
      {data && data.grupos.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-400 uppercase tracking-wide">
                <th className="py-1 pr-4">Identifier bruto</th>
                <th className="py-1 pr-4">Linhas</th>
                <th className="py-1 pr-4">Período</th>
                <th className="py-1"></th>
              </tr>
            </thead>
            <tbody>
              {data.grupos.map((g) => (
                <tr key={g.clientRaw} className="border-t border-gray-100">
                  <td className="py-1.5 pr-4 text-gray-700 font-mono text-xs">{g.clientRaw}</td>
                  <td className="py-1.5 pr-4 text-gray-600">{g.count}</td>
                  <td className="py-1.5 pr-4 text-gray-500 text-xs">{fmtData(g.primeiraSubmissao)} – {fmtData(g.ultimaSubmissao)}</td>
                  <td className="py-1.5 text-right">
                    <button
                      onClick={() => abrirEdicao(g)}
                      className="text-xs font-medium px-2 py-1 rounded-lg hover:opacity-90"
                      style={{ background: BRAND.teal, color: "white" }}
                    >
                      Corrigir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!editando} onClose={() => setEditando(null)} title="Corrigir identificador">
        {editando && (
          <div className="space-y-3">
            <p className="text-xs text-gray-500 font-mono break-all">{editando.clientRaw}</p>
            <label className="block text-xs text-gray-500">
              Sigla
              <input list="siglas" value={sigla} onChange={(e) => setSigla(e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
            </label>
            <label className="block text-xs text-gray-500">
              Programa
              <input list="programas" value={programa} onChange={(e) => setPrograma(e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
            </label>
            <label className="block text-xs text-gray-500">
              Turma
              <input value={turma} onChange={(e) => setTurma(e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" placeholder="ex.: T3 mai.26" />
            </label>
            <datalist id="siglas">{data?.siglasConhecidas.map((s) => <option key={s} value={s} />)}</datalist>
            <datalist id="programas">{data?.programasConhecidos.map((p) => <option key={p} value={p} />)}</datalist>
            <button
              onClick={guardar}
              disabled={aGuardar || !sigla.trim() || !programa.trim() || !turma.trim()}
              className="w-full mt-2 px-3 py-1.5 rounded-lg text-white text-sm font-medium disabled:opacity-40"
              style={{ background: BRAND.teal }}
            >
              {aGuardar ? "A guardar…" : "Guardar"}
            </button>
          </div>
        )}
      </Modal>
    </section>
  );
}

function FormadoresSection() {
  const [data, setData] = useState<TurmaFormador[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [soPendentes, setSoPendentes] = useState(true);
  const [editando, setEditando] = useState<TurmaFormador | null>(null);
  const [formador, setFormador] = useState("");
  const [sessaoInicio, setSessaoInicio] = useState("");
  const [sessaoFim, setSessaoFim] = useState("");
  const [aGuardar, setAGuardar] = useState(false);

  function carregar() {
    fetch("/api/curadoria/formadores")
      .then((r) => r.json())
      .then((d) => (d.error ? setErro(d.error) : (setData(d), setErro(null))))
      .catch(() => setErro("Erro ao carregar."));
  }

  useEffect(carregar, []);

  function abrirEdicao(t: TurmaFormador) {
    setEditando(t);
    setFormador(t.formador ?? "");
    setSessaoInicio(t.sessaoInicio ?? "");
    setSessaoFim(t.sessaoFim ?? "");
  }

  async function guardar() {
    if (!editando) return;
    setAGuardar(true);
    try {
      const r = await fetch("/api/curadoria/formadores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sigla: editando.sigla,
          programa: editando.programa,
          turma: editando.turma,
          formador,
          sessaoInicio: sessaoInicio || null,
          sessaoFim: sessaoFim || null,
        }),
      });
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      setEditando(null);
      carregar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setAGuardar(false);
    }
  }

  const visiveis = data ? (soPendentes ? data.filter((t) => t.fonte !== "contrato") : data) : [];

  return (
    <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>Formador &amp; datas</h2>
        {data && <span className="text-xs text-gray-400">{visiveis.length} de {data.length} turmas</span>}
        <button
          onClick={() => setSoPendentes((v) => !v)}
          className="ml-auto text-xs text-gray-400 hover:text-gray-600 underline"
        >
          {soPendentes ? "mostrar todas" : "mostrar só por confirmar/corrigidas"}
        </button>
      </div>
      {erro && <p className="text-red-500 text-xs">{erro}</p>}
      {!data && !erro && <p className="text-xs text-gray-400">A carregar…</p>}
      {data && visiveis.length === 0 && <p className="text-xs text-gray-400">Nada por confirmar.</p>}
      {data && visiveis.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-400 uppercase tracking-wide">
                <th className="py-1 pr-4">Turma</th>
                <th className="py-1 pr-4">Formador</th>
                <th className="py-1 pr-4">Período</th>
                <th className="py-1 pr-4">Estado</th>
                <th className="py-1"></th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((t) => (
                <tr key={`${t.sigla}-${t.programa}-${t.turma}`} className="border-t border-gray-100">
                  <td className="py-1.5 pr-4 text-gray-700">{t.sigla} — {t.programa} — {t.turma}</td>
                  <td className="py-1.5 pr-4 text-gray-600">{t.formador ?? "—"}</td>
                  <td className="py-1.5 pr-4 text-gray-500 text-xs">{fmtData(t.sessaoInicio)} – {fmtData(t.sessaoFim)}</td>
                  <td className="py-1.5 pr-4"><FonteBadge fonte={t.fonte} /></td>
                  <td className="py-1.5 text-right">
                    <button
                      onClick={() => abrirEdicao(t)}
                      className="text-xs font-medium px-2 py-1 rounded-lg border border-gray-200 hover:bg-gray-50"
                    >
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!editando} onClose={() => setEditando(null)} title="Corrigir formador/datas">
        {editando && (
          <div className="space-y-3">
            <p className="text-xs text-gray-500">{editando.sigla} — {editando.programa} — {editando.turma}</p>
            <label className="block text-xs text-gray-500">
              Formador
              <input value={formador} onChange={(e) => setFormador(e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
            </label>
            <div className="flex gap-2">
              <label className="block text-xs text-gray-500 flex-1">
                Início
                <input type="date" value={sessaoInicio} onChange={(e) => setSessaoInicio(e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
              </label>
              <label className="block text-xs text-gray-500 flex-1">
                Fim
                <input type="date" value={sessaoFim} onChange={(e) => setSessaoFim(e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
              </label>
            </div>
            <p className="text-[11px] text-gray-400">Fica registado como correção manual — nunca escreve no Resource Guru nem na produção.</p>
            <button
              onClick={guardar}
              disabled={aGuardar}
              className="w-full mt-2 px-3 py-1.5 rounded-lg text-white text-sm font-medium disabled:opacity-40"
              style={{ background: BRAND.teal }}
            >
              {aGuardar ? "A guardar…" : "Guardar"}
            </button>
          </div>
        )}
      </Modal>
    </section>
  );
}

export default function CuradoriaPage() {
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: BRAND.teal }}>Curadoria</h1>
            <p className="text-sm text-gray-500">Correção pontual — identificador, formador e datas que o sistema não conseguiu derivar sozinho.</p>
          </div>
          <Link href="/" className="text-sm text-gray-400 hover:text-gray-600">← seletor</Link>
        </header>
        <IdentificadorSection />
        <FormadoresSection />
      </div>
    </main>
  );
}
