"use client";

// Seletor do relatório — mesma lógica do index.html do m4t-op (Cliente → Programa → Período →
// Turmas, com 🗄 arquivar por cliente / programa / período), em listas mais arejadas.
// O âmbito viaja na URL (querystring), não em localStorage, para o link ser partilhável.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Modal from "@/components/Modal";
import { BRAND } from "@/lib/brand";

interface ScopeItem {
  sigla: string;
  programa: string;
  turma: string;
  periodo: string | null;
  periodoKey: number;
}

/** Arquivados agrupados: cliente → linhas "P365 T1" → opções de período (se o código se repetir). */
interface ArquivoData {
  clientes: {
    cliente: string;
    linhas: { programa: string; codigo: string; opcoes: { turma: string; periodo: string | null; entradaId: string }[] }[];
  }[];
  vazias: { cliente: string; entradaId: string; descricao: string }[];
}

const ARQUIVO_VAZIO: ArquivoData = { clientes: [], vazias: [] };

function LinhaArquivada({ linha, onDesarquivar }: { linha: ArquivoData["clientes"][number]["linhas"][number]; onDesarquivar: (entradaId: string, turma: string) => void }) {
  const [i, setI] = useState(0);
  const op = linha.opcoes[Math.min(i, linha.opcoes.length - 1)];
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-sm text-gray-800">
          {linha.programa} {linha.codigo}
        </span>
        {linha.opcoes.length > 1 ? (
          <select value={i} onChange={(e) => setI(Number(e.target.value))} className="text-xs px-1.5 py-1 border border-gray-200 rounded-md">
            {linha.opcoes.map((o, k) => (
              <option key={o.turma} value={k}>
                {o.periodo ?? o.turma}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs text-gray-400">{op.periodo ?? ""}</span>
        )}
      </div>
      <button onClick={() => onDesarquivar(op.entradaId, op.turma)} className="text-xs underline shrink-0" style={{ color: BRAND.teal }}>
        Desarquivar
      </button>
    </li>
  );
}

type AlvoArquivo = { cliente: string; programa?: string; periodo?: string };

const SEM_PERIODO = "sem período";

function descreverArquivo(a: { cliente: string; programa?: string | null; periodo?: string | null }): string {
  if (a.periodo) return `o período ${a.periodo} de ${a.cliente}`;
  if (a.programa) return `o programa ${a.programa} de ${a.cliente}`;
  return `o cliente ${a.cliente}`;
}

function Coluna({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <section className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col min-h-0">
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
        <h2 className="text-sm font-semibold" style={{ color: BRAND.teal }}>{titulo}</h2>
        {acao}
      </div>
      <div className="px-2 pb-2 overflow-y-auto max-h-[55vh]">{children}</div>
    </section>
  );
}

function Linha(props: { ativo: boolean; onClick: () => void; children: ReactNode; onArquivar?: () => void; checkbox?: boolean }) {
  return (
    <div
      className={`group flex items-center gap-2 rounded-lg px-3 py-2.5 cursor-pointer transition ${props.ativo ? "" : "hover:bg-gray-50"}`}
      style={props.ativo ? { background: `${BRAND.teal}14` } : undefined}
      onClick={props.onClick}
    >
      {props.checkbox && <input type="checkbox" checked={props.ativo} readOnly className="pointer-events-none" style={{ accentColor: BRAND.teal }} />}
      <div className="flex-1 min-w-0">{props.children}</div>
      {props.onArquivar && (
        <button
          title="Arquivar"
          onClick={(e) => {
            e.stopPropagation();
            props.onArquivar!();
          }}
          className="text-xs text-gray-400 hover:text-gray-700 px-1.5 py-0.5 rounded"
        >
          🗄 arquivar
        </button>
      )}
    </div>
  );
}

export default function Home() {
  const router = useRouter();
  const [scope, setScope] = useState<ScopeItem[] | null>(null);
  const [arquivo, setArquivo] = useState<ArquivoData>(ARQUIVO_VAZIO);
  const [erro, setErro] = useState<string | null>(null);
  const [pesquisa, setPesquisa] = useState("");
  const [sigla, setSigla] = useState<string | null>(null);
  const [programa, setPrograma] = useState<string | null>(null);
  const [periodos, setPeriodos] = useState<string[]>([]);
  const [turmasOff, setTurmasOff] = useState<string[]>([]); // turmas desmarcadas à mão
  const [confirmar, setConfirmar] = useState<AlvoArquivo | null>(null);
  const [verArquivados, setVerArquivados] = useState(false);

  const carregar = useCallback(() => {
    Promise.all([fetch("/api/report/scope").then((r) => r.json()), fetch("/api/report/archive").then((r) => r.json())])
      .then(([s, a]) => {
        if (!Array.isArray(s)) return setErro(s.error ?? "Erro ao carregar âmbito.");
        setScope(s);
        setArquivo(a && Array.isArray(a.clientes) ? a : ARQUIVO_VAZIO);
      })
      .catch(() => setErro("Erro ao carregar âmbito."));
  }, []);

  useEffect(carregar, [carregar]);

  const clientes = useMemo(() => {
    const m = new Map<string, { sigla: string; programas: Set<string> }>();
    for (const s of scope ?? []) {
      if (!m.has(s.sigla)) m.set(s.sigla, { sigla: s.sigla, programas: new Set() });
      m.get(s.sigla)!.programas.add(s.programa);
    }
    const q = pesquisa.trim().toLowerCase();
    return [...m.values()]
      .filter((c) => !q || c.sigla.toLowerCase().includes(q))
      .sort((a, b) => a.sigla.localeCompare(b.sigla, "pt"));
  }, [scope, pesquisa]);

  const programas = useMemo(() => [...new Set((scope ?? []).filter((s) => s.sigla === sigla).map((s) => s.programa))].sort(), [scope, sigla]);

  const periodosDisponiveis = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of scope ?? []) if (s.sigla === sigla && s.programa === programa) m.set(s.periodo ?? SEM_PERIODO, s.periodoKey);
    return [...m.entries()].sort((a, b) => a[1] - b[1]).map(([p]) => p);
  }, [scope, sigla, programa]);

  const turmas = useMemo(
    () =>
      (scope ?? [])
        .filter((s) => s.sigla === sigla && s.programa === programa && periodos.includes(s.periodo ?? SEM_PERIODO))
        .sort((a, b) => a.periodoKey - b.periodoKey || a.turma.localeCompare(b.turma)),
    [scope, sigla, programa, periodos],
  );
  const turmasOn = turmas.filter((t) => !turmasOff.includes(t.turma));

  function escolherSigla(s: string) {
    setSigla(s);
    setPrograma(null);
    setPeriodos([]);
    setTurmasOff([]);
  }

  function escolherPrograma(p: string) {
    setPrograma(p);
    setTurmasOff([]);
    // Como no antigo: escolhido o programa, os períodos começam todos marcados.
    const ps = (scope ?? []).filter((s) => s.sigla === sigla && s.programa === p).map((s) => s.periodo ?? SEM_PERIODO);
    setPeriodos([...new Set(ps)]);
  }

  const toggle = (lista: string[], v: string) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);

  function verRelatorio() {
    if (!sigla || !programa || turmasOn.length === 0) return;
    const params = new URLSearchParams({ sigla, programa });
    const todasDoPrograma = (scope ?? []).filter((s) => s.sigla === sigla && s.programa === programa).length;
    // Todas as turmas do programa = sem filtro na URL (mesmo scope das edições gravadas "de tudo").
    if (turmasOn.length !== todasDoPrograma) turmasOn.forEach((t) => params.append("turma", t.turma));
    router.push(`/relatorio?${params.toString()}`);
  }

  async function arquivar(alvo: AlvoArquivo) {
    const r = await fetch("/api/report/archive", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(alvo) });
    if (!r.ok) return setErro("Erro ao arquivar.");
    if (!alvo.programa && !alvo.periodo && alvo.cliente === sigla) {
      setSigla(null);
      setPrograma(null);
      setPeriodos([]);
    }
    if (alvo.programa && alvo.programa === programa) setPrograma(null);
    if (alvo.periodo) setPeriodos((ps) => ps.filter((p) => p !== alvo.periodo));
    carregar();
  }

  /** Desarquiva só esta turma (as outras do mesmo arquivo continuam arquivadas). */
  async function desarquivar(id: string, turma?: string) {
    const qs = new URLSearchParams({ id });
    if (turma) qs.set("turma", turma);
    await fetch(`/api/report/archive?${qs}`, { method: "DELETE" });
    carregar();
  }

  const totalArquivadas = arquivo.clientes.reduce((n, c) => n + c.linhas.reduce((m, l) => m + l.opcoes.length, 0), 0) + arquivo.vazias.length;

  const clienteSel = clientes.find((c) => c.sigla === sigla);

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="max-w-6xl mx-auto space-y-5">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: BRAND.teal }}>Gerar relatório</h1>
            <p className="text-sm text-gray-500">Cliente → programa → períodos → turmas.</p>
          </div>
          <div className="flex items-center gap-4 text-sm whitespace-nowrap">
            <Link href="/definicoes" className="text-gray-400 hover:text-gray-600">Definições</Link>
            <Link href="/curadoria" className="text-gray-400 hover:text-gray-600">Curadoria</Link>
            <button
              onClick={async () => {
                await fetch("/api/entrar", { method: "DELETE" });
                window.location.href = "/entrar";
              }}
              className="text-gray-400 hover:text-gray-600"
            >
              Sair
            </button>
          </div>
        </header>

        {erro && <p className="text-red-500 text-sm">{erro}</p>}
        {!scope && !erro && <p className="text-sm text-gray-400">A carregar…</p>}

        {scope && (
          <>
            <div className="grid gap-4 md:grid-cols-3 items-start">
              <Coluna
                titulo={`Cliente (${clientes.length})`}
                acao={
                  <input
                    value={pesquisa}
                    onChange={(e) => setPesquisa(e.target.value)}
                    placeholder="Procurar…"
                    className="w-32 px-2 py-1 text-sm border border-gray-200 rounded-md"
                  />
                }
              >
                {clientes.map((c) => (
                  <Linha key={c.sigla} ativo={sigla === c.sigla} onClick={() => escolherSigla(c.sigla)} onArquivar={() => setConfirmar({ cliente: c.sigla })}>
                    <div className="text-sm font-medium text-gray-800">{c.sigla}</div>
                  </Linha>
                ))}
                {clientes.length === 0 && <p className="text-sm text-gray-400 px-3 py-2">Nenhum cliente.</p>}
              </Coluna>

              <Coluna titulo="Programa">
                {!sigla && <p className="text-sm text-gray-400 px-3 py-2">Escolhe um cliente.</p>}
                {sigla &&
                  programas.map((p) => (
                    <Linha key={p} ativo={programa === p} onClick={() => escolherPrograma(p)} onArquivar={() => setConfirmar({ cliente: sigla, programa: p })}>
                      <div className="text-sm font-medium text-gray-800">{p}</div>
                    </Linha>
                  ))}
              </Coluna>

              <Coluna
                titulo="Período"
                acao={
                  programa && (
                    <button onClick={() => setPeriodos(periodosDisponiveis)} className="text-xs px-2 py-1 rounded-md border" style={{ borderColor: BRAND.teal, color: BRAND.teal }}>
                      Selecionar todos
                    </button>
                  )
                }
              >
                {!programa && <p className="text-sm text-gray-400 px-3 py-2">Escolhe um programa.</p>}
                {programa &&
                  periodosDisponiveis.map((p) => (
                    <Linha
                      key={p}
                      checkbox
                      ativo={periodos.includes(p)}
                      onClick={() => setPeriodos((ps) => toggle(ps, p))}
                      onArquivar={p === SEM_PERIODO ? undefined : () => setConfirmar({ cliente: sigla!, periodo: p })}
                    >
                      <div className="text-sm text-gray-800">{p}</div>
                    </Linha>
                  ))}
              </Coluna>
            </div>

            {programa && turmas.length > 0 && (
              <section className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
                <h2 className="text-sm font-semibold mb-3" style={{ color: BRAND.teal }}>
                  {clienteSel?.sigla} · {programa} — turmas ({turmasOn.length}/{turmas.length})
                </h2>
                <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                  {turmas.map((t) => (
                    <Linha key={t.turma} checkbox ativo={!turmasOff.includes(t.turma)} onClick={() => setTurmasOff((o) => toggle(o, t.turma))}>
                      <span className="text-sm text-gray-800">{t.turma}</span>
                      {t.periodo && <span className="text-xs text-gray-400"> · {t.periodo}</span>}
                    </Linha>
                  ))}
                </div>
              </section>
            )}

            <div className="flex items-center gap-4">
              <button
                onClick={verRelatorio}
                disabled={!sigla || !programa || turmasOn.length === 0}
                className="px-5 py-2.5 rounded-xl text-white text-sm font-semibold transition hover:opacity-90 disabled:opacity-40"
                style={{ background: BRAND.teal }}
              >
                Ver Relatório
              </button>
              <button onClick={() => setVerArquivados((v) => !v)} className="text-sm text-gray-500 hover:text-gray-700 underline">
                🗄 Arquivados ({totalArquivadas})
              </button>
            </div>

            {verArquivados && (
              <section className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
                <h2 className="text-sm font-semibold mb-2" style={{ color: BRAND.teal }}>Arquivados</h2>
                {totalArquivadas === 0 && <p className="text-sm text-gray-400">Nada arquivado.</p>}
                <div className="space-y-4">
                  {arquivo.clientes.map((c) => (
                    <div key={c.cliente}>
                      <div className="text-sm font-semibold text-gray-800">{c.cliente}</div>
                      <ul className="divide-y divide-gray-100 pl-3">
                        {c.linhas.map((l) => (
                          <LinhaArquivada key={l.programa + l.codigo} linha={l} onDesarquivar={desarquivar} />
                        ))}
                      </ul>
                    </div>
                  ))}
                  {arquivo.vazias.map((v) => (
                    <div key={v.entradaId} className="flex items-center justify-between gap-3">
                      <span className="text-sm text-gray-500">
                        <b className="text-gray-800">{v.cliente}</b> {v.descricao} <span className="text-xs text-gray-400">(sem turmas com respostas)</span>
                      </span>
                      <button onClick={() => desarquivar(v.entradaId)} className="text-xs underline" style={{ color: BRAND.teal }}>
                        Desarquivar
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      <Modal
        open={confirmar !== null}
        onClose={() => setConfirmar(null)}
        title="Arquivar"
        size="sm"
        footer={
          <>
            <button onClick={() => setConfirmar(null)} className="px-3 py-1.5 text-sm text-gray-600">Cancelar</button>
            <button
              onClick={() => {
                if (confirmar) arquivar(confirmar);
                setConfirmar(null);
              }}
              className="px-3 py-1.5 rounded-lg text-sm text-white"
              style={{ background: BRAND.teal }}
            >
              Arquivar
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-600">
          Arquivar {confirmar ? descreverArquivo(confirmar) : ""}? Deixa de aparecer no seletor. Não apaga respostas e pode ser desarquivado em baixo.
        </p>
      </Modal>
    </main>
  );
}
