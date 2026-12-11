"use client";

// Seletor do relatório — mesma lógica do index.html do m4t-op (Cliente → Programa → Período →
// Turmas, com 🗄 arquivar por cliente / programa / período), em listas mais arejadas.
// O âmbito viaja na URL (querystring), não em localStorage, para o link ser partilhável.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import { BRAND } from "@/lib/brand";
import { urlCombinado } from "@/lib/combinado";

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

function IconeArquivo({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4" />
    </svg>
  );
}

function IconeVisto({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function LinhaArquivada({ linha, onDesarquivar }: { linha: ArquivoData["clientes"][number]["linhas"][number]; onDesarquivar: (entradaId: string, turma: string) => void }) {
  const [i, setI] = useState(0);
  const op = linha.opcoes[Math.min(i, linha.opcoes.length - 1)];
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-sm font-medium text-gray-800">
          {linha.programa} {linha.codigo}
        </span>
        {linha.opcoes.length > 1 ? (
          <select value={i} onChange={(e) => setI(Number(e.target.value))} className="text-xs px-2 py-1 border border-gray-200 rounded-full bg-white">
            {linha.opcoes.map((o, k) => (
              <option key={o.turma} value={k}>
                {o.periodo ?? o.turma}
              </option>
            ))}
          </select>
        ) : (
          op.periodo && <span className="text-xs text-gray-500 bg-gray-100 rounded-full px-2 py-0.5">{op.periodo}</span>
        )}
      </div>
      <button
        onClick={() => onDesarquivar(op.entradaId, op.turma)}
        className="text-xs font-medium px-3 py-1 rounded-full border transition hover:bg-gray-50 shrink-0"
        style={{ color: BRAND.teal, borderColor: `${BRAND.teal}55` }}
      >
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

function Passo({ n, titulo, ativo, feito, contagem, acao, children }: { n: number; titulo: string; ativo: boolean; feito: boolean; contagem?: number; acao?: ReactNode; children: ReactNode }) {
  return (
    <section
      className="bg-white rounded-2xl border flex flex-col min-h-0 transition-shadow"
      style={{ borderColor: ativo ? `${BRAND.teal}66` : "#e5e7eb", boxShadow: ativo ? `0 8px 24px -12px ${BRAND.teal}55` : "0 1px 2px rgba(0,0,0,0.04)" }}
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <span
            className="w-6 h-6 rounded-full grid place-items-center text-xs font-semibold"
            style={feito || ativo ? { background: BRAND.teal, color: "white" } : { background: "#f3f4f6", color: "#9ca3af" }}
          >
            {feito ? <IconeVisto /> : n}
          </span>
          <h2 className="text-sm font-semibold text-gray-800">{titulo}</h2>
          {contagem !== undefined && <span className="text-xs text-gray-400 tabular-nums">{contagem}</span>}
        </div>
        {acao}
      </div>
      <div className="p-2 overflow-y-auto max-h-[52vh]">{children}</div>
    </section>
  );
}

function Vazio({ children }: { children: ReactNode }) {
  return <p className="text-sm text-gray-400 px-3 py-6 text-center">{children}</p>;
}

function Linha(props: { ativo: boolean; onClick: () => void; children: ReactNode; detalhe?: ReactNode; onArquivar?: () => void; checkbox?: boolean; inicial?: string }) {
  return (
    <div
      className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 cursor-pointer transition ${props.ativo ? "" : "hover:bg-gray-50"}`}
      style={props.ativo ? { background: `${BRAND.teal}12` } : undefined}
      onClick={props.onClick}
    >
      {props.ativo && !props.checkbox && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-full" style={{ background: BRAND.teal }} />}
      {props.checkbox && (
        <span
          className="w-[18px] h-[18px] rounded-md border grid place-items-center shrink-0 transition"
          style={props.ativo ? { background: BRAND.teal, borderColor: BRAND.teal, color: "white" } : { borderColor: "#d1d5db", background: "white" }}
        >
          {props.ativo && <IconeVisto className="w-3 h-3" />}
        </span>
      )}
      {props.inicial !== undefined && (
        <span
          className="w-8 h-8 rounded-lg grid place-items-center text-[11px] font-bold shrink-0 tracking-tight"
          style={props.ativo ? { background: BRAND.teal, color: "white" } : { background: "#f3f4f6", color: BRAND.charcoalAlt }}
        >
          {props.inicial}
        </span>
      )}
      <div className="flex-1 min-w-0">{props.children}</div>
      {props.detalhe && <span className="text-xs text-gray-400 tabular-nums shrink-0">{props.detalhe}</span>}
      {props.onArquivar && (
        <button
          title="Arquivar"
          aria-label="Arquivar"
          onClick={(e) => {
            e.stopPropagation();
            props.onArquivar!();
          }}
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-gray-400 hover:text-gray-700 hover:bg-white p-1.5 rounded-lg transition shrink-0"
        >
          <IconeArquivo />
        </button>
      )}
    </div>
  );
}

/** Iniciais para o "avatar" do cliente (ignora &&, _ e afins). */
function iniciais(sigla: string): string {
  const limpo = sigla.replace(/[^A-Za-z0-9À-ÿ]/g, "");
  return (limpo || sigla).slice(0, 2).toUpperCase();
}

export default function Home() {
  const router = useRouter();
  const [scope, setScope] = useState<ScopeItem[] | null>(null);
  const [arquivo, setArquivo] = useState<ArquivoData>(ARQUIVO_VAZIO);
  const [erro, setErro] = useState<string | null>(null);
  const [pesquisa, setPesquisa] = useState("");
  const [sigla, setSigla] = useState<string | null>(null);
  const [programasSel, setProgramasSel] = useState<string[]>([]);
  // Por programa: períodos escolhidos e turmas desmarcadas à mão (dentro desses períodos).
  const [periodosSel, setPeriodosSel] = useState<Record<string, string[]>>({});
  const [turmasOff, setTurmasOff] = useState<Record<string, string[]>>({});
  // Programas escolhidos em acordeão: um aberto de cada vez (o último escolhido abre sozinho);
  // fechados mostram só um resumo — com muitas turmas, vêem-se todos os programas sem scroll.
  const [programaAberto, setProgramaAberto] = useState<string | null>(null);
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

  const programasDisponiveis = useMemo(() => [...new Set((scope ?? []).filter((s) => s.sigla === sigla).map((s) => s.programa))].sort(), [scope, sigla]);

  const periodosDe = (p: string) => {
    const m = new Map<string, number>();
    for (const s of scope ?? []) if (s.sigla === sigla && s.programa === p) m.set(s.periodo ?? SEM_PERIODO, s.periodoKey);
    return [...m.entries()].sort((a, b) => a[1] - b[1]).map(([x]) => x);
  };
  const turmasDe = (p: string) =>
    (scope ?? [])
      .filter((s) => s.sigla === sigla && s.programa === p && (periodosSel[p] ?? []).includes(s.periodo ?? SEM_PERIODO))
      .sort((a, b) => a.periodoKey - b.periodoKey || a.turma.localeCompare(b.turma));
  const turmasOnDe = (p: string) => turmasDe(p).filter((t) => !(turmasOff[p] ?? []).includes(t.turma));
  const prontos = programasSel.filter((p) => turmasOnDe(p).length > 0);
  const totalTurmas = prontos.reduce((n, p) => n + turmasOnDe(p).length, 0);
  const todosProgramas = programasDisponiveis.length > 0 && programasSel.length === programasDisponiveis.length;

  const semChave = <T,>(o: Record<string, T>, k: string) => Object.fromEntries(Object.entries(o).filter(([x]) => x !== k));
  const toggle = (lista: string[], v: string) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);

  function limparTudo() {
    setProgramaAberto(null);
    setProgramasSel([]);
    setPeriodosSel({});
    setTurmasOff({});
  }

  function escolherSigla(s: string) {
    setSigla(s);
    limparTudo();
  }

  function removerPrograma(p: string) {
    setProgramasSel((ps) => ps.filter((x) => x !== p));
    setProgramaAberto((a) => (a === p ? null : a));
    setPeriodosSel((o) => semChave(o, p));
    setTurmasOff((o) => semChave(o, p));
  }

  // Nada pré-selecionado: ao escolher um programa, os períodos e as turmas começam vazios.
  const togglePrograma = (p: string) => {
    if (programasSel.includes(p)) return removerPrograma(p);
    setProgramasSel((ps) => [...ps, p]);
    setProgramaAberto(p);
  };
  const selecionarTodosProgramas = () => (todosProgramas ? limparTudo() : setProgramasSel(programasDisponiveis));

  const setPeriodosDe = (p: string, lista: string[]) => setPeriodosSel((o) => ({ ...o, [p]: lista }));
  const setTurmasOffDe = (p: string, lista: string[]) => setTurmasOff((o) => ({ ...o, [p]: lista }));

  function urlRelatorio(p: string): string {
    const params = new URLSearchParams({ sigla: sigla!, programa: p });
    const todasDoPrograma = (scope ?? []).filter((s) => s.sigla === sigla && s.programa === p).length;
    const on = turmasOnDe(p);
    // Todas as turmas do programa = sem filtro na URL (mesmo scope das edições gravadas "de tudo").
    if (on.length !== todasDoPrograma) on.forEach((t) => params.append("turma", t.turma));
    return `/relatorio?${params.toString()}`;
  }

  /** Relatório combinado (ADR 0003): todos os programas prontos num só deck, pela ordem da coluna
   * Programa. Todas as turmas de um programa = "p=PROG", como o individual sem turma=. */
  function verCombinado() {
    if (!sigla || prontos.length < 2) return;
    const blocos = programasDisponiveis
      .filter((p) => prontos.includes(p))
      .map((p) => {
        const on = turmasOnDe(p);
        return { programa: p, turmas: on.length === nTurmasPrograma(p) ? [] : on.map((t) => t.turma) };
      });
    router.push(urlCombinado(sigla, blocos));
  }

  // Um relatório por programa: com vários, cada um abre no seu separador.
  function verRelatorios() {
    if (!sigla || prontos.length === 0) return;
    if (prontos.length === 1) return router.push(urlRelatorio(prontos[0]));
    prontos.forEach((p) => window.open(urlRelatorio(p), "_blank"));
  }

  async function arquivar(alvo: AlvoArquivo) {
    const r = await fetch("/api/report/archive", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(alvo) });
    if (!r.ok) return setErro("Erro ao arquivar.");
    if (!alvo.programa && !alvo.periodo && alvo.cliente === sigla) {
      setSigla(null);
      limparTudo();
    }
    if (alvo.programa) removerPrograma(alvo.programa);
    if (alvo.periodo) setPeriodosSel((o) => Object.fromEntries(Object.entries(o).map(([p, ps]) => [p, ps.filter((x) => x !== alvo.periodo)])));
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
  const nTurmasPrograma = (p: string) => (scope ?? []).filter((s) => s.sigla === sigla && s.programa === p).length;
  const nTurmasPeriodo = (p: string, per: string) => (scope ?? []).filter((s) => s.sigla === sigla && s.programa === p && (s.periodo ?? SEM_PERIODO) === per).length;
  const passoAtual = !sigla ? 1 : programasSel.length === 0 ? 2 : 3;
  const pronto = prontos.length > 0;

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white px-4 pt-8 pb-28">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-semibold tracking-tight" style={{ color: BRAND.charcoal }}>
              Gerar relatório
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">Escolhe o cliente, o programa e os períodos — as turmas ajustam-se em baixo.</p>
          </div>
          <button
            onClick={() => setVerArquivados((v) => !v)}
            className="inline-flex items-center gap-2 text-sm px-3.5 py-2 rounded-full border bg-white transition hover:bg-gray-50"
            style={verArquivados ? { borderColor: BRAND.teal, color: BRAND.teal } : { borderColor: "#e5e7eb", color: "#4b5563" }}
          >
            <IconeArquivo />
            Arquivados
            <span className="text-xs rounded-full px-1.5 py-0.5 bg-gray-100 text-gray-600 tabular-nums">{totalArquivadas}</span>
          </button>
        </header>

        {erro && <p className="text-sm rounded-xl px-4 py-3 bg-red-50 text-red-700 border border-red-100">{erro}</p>}
        {!scope && !erro && (
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((k) => (
              <div key={k} className="h-64 rounded-2xl bg-gray-100 animate-pulse" />
            ))}
          </div>
        )}

        {scope && (
          <>
            {verArquivados && (
              <section className="bg-white rounded-2xl border border-gray-200 p-5">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-sm font-semibold text-gray-800">Arquivados</h2>
                  <button onClick={() => setVerArquivados(false)} className="text-xs text-gray-400 hover:text-gray-700">
                    Fechar
                  </button>
                </div>
                {totalArquivadas === 0 && <Vazio>Nada arquivado.</Vazio>}
                <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
                  {arquivo.clientes.map((c) => (
                    <div key={c.cliente}>
                      <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                        <span className="w-6 h-6 rounded-md grid place-items-center text-[10px] font-bold bg-gray-100 text-gray-600">{iniciais(c.cliente)}</span>
                        {c.cliente}
                      </div>
                      <ul className="divide-y divide-gray-100 pl-8">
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
                      <button
                        onClick={() => desarquivar(v.entradaId)}
                        className="text-xs font-medium px-3 py-1 rounded-full border shrink-0"
                        style={{ color: BRAND.teal, borderColor: `${BRAND.teal}55` }}
                      >
                        Desarquivar
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="grid gap-4 md:grid-cols-2 items-start">
              <Passo n={1} titulo="Cliente" contagem={clientes.length} ativo={passoAtual === 1} feito={Boolean(sigla)}>
                <div className="sticky -top-2 z-10 bg-white px-1 pt-1 pb-2 -mt-1">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4 absolute left-4 top-[22px] -translate-y-1/2 text-gray-400" aria-hidden>
                    <circle cx="11" cy="11" r="7" />
                    <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                  </svg>
                  <input
                    value={pesquisa}
                    onChange={(e) => setPesquisa(e.target.value)}
                    placeholder="Procurar cliente…"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-gray-50 border border-transparent rounded-xl outline-none transition focus:bg-white focus:border-gray-200"
                  />
                </div>
                {clientes.map((c) => (
                  <Linha
                    key={c.sigla}
                    inicial={iniciais(c.sigla)}
                    ativo={sigla === c.sigla}
                    onClick={() => escolherSigla(c.sigla)}
                    onArquivar={() => setConfirmar({ cliente: c.sigla })}
                    detalhe={c.programas.size > 1 ? `${c.programas.size} prog.` : undefined}
                  >
                    <div className="text-sm font-medium text-gray-800 truncate">{c.sigla}</div>
                  </Linha>
                ))}
                {clientes.length === 0 && <Vazio>Nenhum cliente.</Vazio>}
              </Passo>

              <Passo
                n={2}
                titulo="Programa"
                contagem={sigla ? programasDisponiveis.length : undefined}
                ativo={passoAtual === 2}
                feito={programasSel.length > 0}
                acao={
                  sigla &&
                  programasDisponiveis.length > 0 && (
                    <button onClick={selecionarTodosProgramas} className="text-xs font-medium px-2.5 py-1 rounded-full transition hover:bg-gray-50" style={{ color: BRAND.teal }}>
                      {todosProgramas ? "Limpar seleção" : "Selecionar todos"}
                    </button>
                  )
                }
              >
                {!sigla && <Vazio>Escolhe um cliente.</Vazio>}
                {sigla &&
                  programasDisponiveis.map((p) => {
                    const n = nTurmasPrograma(p);
                    return (
                      <Linha
                        key={p}
                        checkbox
                        ativo={programasSel.includes(p)}
                        onClick={() => togglePrograma(p)}
                        onArquivar={() => setConfirmar({ cliente: sigla, programa: p })}
                        detalhe={`${n} turma${n === 1 ? "" : "s"}`}
                      >
                        <div className="text-sm font-medium text-gray-800">{p}</div>
                      </Linha>
                    );
                  })}
              </Passo>
            </div>

            {programasSel.map((p) => {
              const periodos = periodosSel[p] ?? [];
              const disponiveis = periodosDe(p);
              const turmas = turmasDe(p);
              const on = turmasOnDe(p);
              const off = turmasOff[p] ?? [];
              const todosPeriodos = disponiveis.length > 0 && periodos.length === disponiveis.length;
              const todasTurmas = turmas.length > 0 && on.length === turmas.length;
              const aberto = programaAberto === p;
              return (
                <section key={p} className={`bg-white rounded-2xl border p-5 space-y-4 ${aberto ? "border-gray-300 shadow-sm" : "border-gray-200"}`}>
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setProgramaAberto(aberto ? null : p)}
                      aria-expanded={aberto}
                      className="min-w-0 flex-1 flex items-center gap-2.5 text-left"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`w-4 h-4 shrink-0 text-gray-400 transition-transform ${aberto ? "rotate-90" : ""}`}
                        aria-hidden
                      >
                        <path d="M9 6l6 6-6 6" />
                      </svg>
                      <h2 className="text-base font-semibold" style={{ color: BRAND.charcoal }}>
                        {p} <span className="text-gray-400 font-normal text-sm tabular-nums">{on.length} turma{on.length === 1 ? "" : "s"} selecionada{on.length === 1 ? "" : "s"}</span>
                      </h2>
                      {!aberto && (
                        <span className={`text-xs truncate ${periodos.length === 0 ? "text-amber-600" : "text-gray-500"}`}>
                          {periodos.length === 0 ? "· falta escolher os períodos" : `· ${periodos.join(", ")}`}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={() => router.push(urlRelatorio(p))}
                      disabled={on.length === 0}
                      className="text-sm font-medium px-4 py-1.5 rounded-full text-white transition hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
                      style={{ background: BRAND.teal }}
                    >
                      Ver relatório
                    </button>
                  </div>

                  {aberto && (
                  <div className="grid gap-4 md:grid-cols-3 items-start">
                    <Passo
                      n={3}
                      titulo="Período"
                      ativo={periodos.length === 0}
                      feito={periodos.length > 0}
                      acao={
                        <button onClick={() => setPeriodosDe(p, todosPeriodos ? [] : disponiveis)} className="text-xs font-medium px-2.5 py-1 rounded-full transition hover:bg-gray-50" style={{ color: BRAND.teal }}>
                          {todosPeriodos ? "Limpar seleção" : "Selecionar todos"}
                        </button>
                      }
                    >
                      {disponiveis.map((per) => {
                        const n = nTurmasPeriodo(p, per);
                        return (
                          <Linha
                            key={per}
                            checkbox
                            ativo={periodos.includes(per)}
                            onClick={() => setPeriodosDe(p, toggle(periodos, per))}
                            onArquivar={per === SEM_PERIODO ? undefined : () => setConfirmar({ cliente: sigla!, periodo: per })}
                            detalhe={`${n} turma${n === 1 ? "" : "s"}`}
                          >
                            <div className={`text-sm ${per === SEM_PERIODO ? "text-gray-400 italic" : "text-gray-800"}`}>{per}</div>
                          </Linha>
                        );
                      })}
                    </Passo>

                    <div className="md:col-span-2 rounded-2xl border border-gray-200 p-4">
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <h3 className="text-sm font-semibold text-gray-800">
                          Turmas <span className="text-gray-400 font-normal tabular-nums">{on.length} de {turmas.length}</span>
                        </h3>
                        {turmas.length > 0 && (
                          <button
                            onClick={() => setTurmasOffDe(p, todasTurmas ? turmas.map((t) => t.turma) : [])}
                            className="text-xs font-medium px-2.5 py-1 rounded-full transition hover:bg-gray-50"
                            style={{ color: BRAND.teal }}
                          >
                            {todasTurmas ? "Limpar seleção" : "Selecionar todos"}
                          </button>
                        )}
                      </div>
                      {turmas.length === 0 && <Vazio>Escolhe pelo menos um período.</Vazio>}
                      <div className="flex flex-wrap gap-2">
                        {turmas.map((t) => {
                          const ligada = !off.includes(t.turma);
                          return (
                            <button
                              key={t.turma}
                              onClick={() => setTurmasOffDe(p, toggle(off, t.turma))}
                              className="inline-flex items-center gap-1.5 pl-2.5 pr-3 py-1.5 rounded-full border text-sm transition"
                              style={ligada ? { background: `${BRAND.teal}12`, borderColor: `${BRAND.teal}66`, color: BRAND.teal } : { background: "white", borderColor: "#e5e7eb", color: "#9ca3af" }}
                            >
                              <span className="w-4 h-4 rounded-full grid place-items-center" style={ligada ? { background: BRAND.teal, color: "white" } : { border: "1.5px solid #d1d5db" }}>
                                {ligada && <IconeVisto className="w-2.5 h-2.5" />}
                              </span>
                              <span className={ligada ? "font-medium" : "line-through decoration-gray-300"}>{t.turma}</span>
                              {t.periodo && !t.turma.replace(/\s/g, "").includes(t.periodo.replace(/\s/g, "")) && <span className="text-xs opacity-70">· {t.periodo}</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  )}
                </section>
              );
            })}
          </>
        )}
      </div>

      {scope && (
        <div className="fixed bottom-0 inset-x-0 z-20 border-t border-gray-200 bg-white/85 backdrop-blur">
          <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm min-w-0 flex-wrap">
              {sigla ? (
                <>
                  <span className="font-semibold text-gray-800">{clienteSel?.sigla ?? sigla}</span>
                  {programasSel.length > 0 && (
                    <>
                      <span className="text-gray-300">/</span>
                      <span className="font-medium text-gray-700">
                        {programasSel.length} programa{programasSel.length === 1 ? "" : "s"}
                      </span>
                      <span className="text-gray-300">/</span>
                      <span className="text-gray-500 tabular-nums">
                        {totalTurmas} turma{totalTurmas === 1 ? "" : "s"}
                      </span>
                    </>
                  )}
                </>
              ) : (
                <span className="text-gray-400">Nenhuma seleção</span>
              )}
            </div>
            {prontos.length > 1 ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={verRelatorios}
                  className="px-4 py-2.5 rounded-full border border-gray-200 bg-white text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
                >
                  Ver {prontos.length} relatórios em separado
                </button>
                <button
                  onClick={verCombinado}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-white text-sm font-semibold transition hover:brightness-110"
                  style={{ background: BRAND.teal, boxShadow: `0 6px 16px -6px ${BRAND.teal}` }}
                >
                  Ver relatório combinado
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden>
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </button>
              </div>
            ) : (
              <button
                onClick={verRelatorios}
                disabled={!pronto}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-white text-sm font-semibold transition hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                style={{ background: BRAND.teal, boxShadow: pronto ? `0 6px 16px -6px ${BRAND.teal}` : undefined }}
              >
                Ver relatório
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden>
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            )}
          </div>
        </div>
      )}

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
              className="px-4 py-1.5 rounded-full text-sm text-white"
              style={{ background: BRAND.teal }}
            >
              Arquivar
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-600">
          Arquivar {confirmar ? descreverArquivo(confirmar) : ""}? Deixa de aparecer no seletor. Não apaga respostas e pode ser desarquivado em &ldquo;Arquivados&rdquo;.
        </p>
      </Modal>
    </main>
  );
}
