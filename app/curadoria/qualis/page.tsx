"use client";

// /curadoria/qualis — gestora das turmas da folha "Cursos Todos" (QUALIS).
// Por turma: corrigir o identificador (as respostas passam a contar para o certo), excluir,
// fixar valores à mão, ou adicionar uma turma que não vem do Tally. O Apps Script do QUALIS lê
// o resultado de /api/qualis/medias de hora a hora. Nunca altera as respostas.

import { useCallback, useEffect, useMemo, useState } from "react";
import { BRAND } from "@/lib/brand";
import Modal from "@/components/Modal";
import DefinicoesTabs from "@/components/DefinicoesTabs";

interface Resumo {
  ident: string;
  primeira: string | null;
  submissoes: number;
  nps: number | null;
  formador: number | null;
  porFormador: Record<string, number | null>;
}
interface Final extends Resumo {
  manual: boolean;
  fixo: { nps: number | null; formador: number | null } | null;
  quem: string | null;
  juntou: string[];
}
interface Regra {
  ident: string;
  novoIdent: string | null;
  excluida: boolean;
  manual: boolean;
  mes: string | null;
  nps: number | null;
  formador: number | null;
  quem: string | null;
  nota: string | null;
  updatedAt: string;
}
interface Dados {
  origem: Resumo[];
  final: Final[];
  excluidas: string[];
  regras: Regra[];
}

type Filtro = "todas" | "porValidar" | "regra" | "excluidas" | "manuais";

interface SugestoesTodas {
  sugestoes: Record<
    string,
    {
      relatorio?: { siglas: string[]; fonte: string };
      rg?: { proposta: string[]; confianca: "provavel" | "duvida"; candidatos: { sigla: string; peso: number }[] };
    }
  >;
  rgLigado: boolean;
  rgAviso: string | null;
  apagados: { id: number; bookings: number }[]; // recursos apagados no RG ainda sem sigla
}

/** Palpites (27 nov 2026) para os recursos apagados no Resource Guru, pelo "quem deu?" das turmas onde
 *  aparecem na folha. Só sugestão no campo — vale o que o Gonçalo gravar. */
const PALPITE_APAGADOS: Record<number, string> = { 838642: "MT", 796057: "DM", 855157: "DM", 789475: "MS" };

/** "CFA EL T1 set. 26" → "cfa el t1 set.26" (para casar turmas escritas de formas ligeiramente diferentes). */
const comparavel = (s: string) => s.trim().replace(/\s+/g, " ").replace(/\.\s+/g, ".").toLowerCase();

interface Sugestao {
  relatorio: { siglas: string[]; fonte: string; texto: string } | null;
  rg: { ligado: boolean; cliente?: string | null; sugestoes?: { sigla: string; nome: string; sessoes: number }[]; aviso?: string } | null;
}

const fmt = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("pt-PT", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const mesDe = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-PT", { month: "short", year: "numeric", timeZone: "Europe/Lisbon" }) : "—");

function Badge({ cor, children }: { cor: "teal" | "laranja" | "vermelho" | "cinza"; children: React.ReactNode }) {
  const c = {
    teal: { bg: "#e6f4f1", fg: BRAND.teal },
    laranja: { bg: "#fdf0e0", fg: "#a3785f" },
    vermelho: { bg: "#fdeaea", fg: "#b54747" },
    cinza: { bg: "#f3f4f6", fg: "#6b7280" },
  }[cor];
  return (
    <span className="text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap" style={{ background: c.bg, color: c.fg }}>
      {children}
    </span>
  );
}

interface Linha {
  ident: string;
  submissoes: number;
  nps: number | null;
  formador: number | null;
  porFormador: Record<string, number | null>;
  primeira: string | null;
  regra: Regra | null;
  final: Final | null;
}

/** Iniciais dos formadores que vêm das perguntas ("O formador Gonçalo Fidalgo…" → GF). */
function quemAuto(l: Linha): string {
  return Object.keys(l.final?.porFormador ?? l.porFormador ?? {})
    .map((n) => {
      const p = n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().split(/\s+/);
      return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
    })
    .join(", ");
}

/** Opções de "quem deu?" para escolher com um clique: das perguntas, do relatório e do Resource Guru. */
function SugestoesQuem({
  perguntas,
  sug,
  escolhidos,
  onAlternar,
}: {
  perguntas: string;
  sug: Sugestao | "a carregar" | null;
  escolhidos: string[];
  onAlternar: (sigla: string) => void;
}) {
  const fontes: { rotulo: string; siglas: { sigla: string; extra?: string }[] }[] = [];
  if (perguntas) fontes.push({ rotulo: "Perguntas do formulário", siglas: perguntas.split(", ").map((s) => ({ sigla: s })) });
  if (sug && sug !== "a carregar") {
    if (sug.relatorio?.siglas.length)
      fontes.push({
        rotulo: sug.relatorio.fonte === "override" ? "Relatório (corrigido à mão)" : "Relatório (Resource Guru)",
        siglas: sug.relatorio.siglas.map((s) => ({ sigla: s })),
      });
    if (sug.rg?.sugestoes?.length)
      fontes.push({
        rotulo: `Resource Guru — bookings${sug.rg.cliente ? ` de ${sug.rg.cliente}` : ""}`,
        siglas: sug.rg.sugestoes.map((s) => ({ sigla: s.sigla, extra: `${s.sessoes} pts` })),
      });
  }
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-gray-500">Sugestões — clica para escolher (podes escolher mais do que um)</p>
      {sug === "a carregar" && <p className="text-xs text-gray-400">A procurar no relatório e no Resource Guru…</p>}
      {fontes.map((f) => (
        <div key={f.rotulo} className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-gray-400 w-48 shrink-0">{f.rotulo}</span>
          {f.siglas.map(({ sigla, extra }) => {
            const on = escolhidos.includes(sigla);
            return (
              <button
                key={sigla}
                type="button"
                onClick={() => onAlternar(sigla)}
                className="px-2.5 py-1 rounded-full text-xs font-medium border"
                style={on ? { background: BRAND.teal, color: "white", borderColor: BRAND.teal } : { borderColor: "#e5e7eb", color: "#374151" }}
              >
                {on ? "✓ " : ""}
                {sigla}
                {extra && <span className={on ? "opacity-80" : "text-gray-400"}> · {extra}</span>}
              </button>
            );
          })}
        </div>
      ))}
      {sug !== "a carregar" && fontes.length === 0 && (
        <p className="text-xs text-gray-400">
          Sem sugestões{sug && sug.rg && !sug.rg.ligado ? " (Resource Guru não ligado — Curadoria → Ligar ao Resource Guru)" : ""}. Escreve as iniciais à mão.
        </p>
      )}
      {sug && sug !== "a carregar" && sug.rg?.aviso && <p className="text-xs text-gray-400">{sug.rg.aviso}</p>}
    </div>
  );
}

/** Recursos apagados no Resource Guru: sem nome na API, mas com bookings antigos. Dar-lhes a sigla
 *  faz a sugestão deixar de os perder (vale a partir do próximo carregamento da página). */
function RecursosApagados({ apagados }: { apagados: { id: number; bookings: number }[] }) {
  const [valores, setValores] = useState<Record<number, string>>({});
  const [gravados, setGravados] = useState<Record<number, string>>({});
  async function gravar(id: number) {
    const sigla = (valores[id] ?? PALPITE_APAGADOS[id] ?? "").trim().toUpperCase();
    if (!sigla) return;
    const r = await fetch("/api/curadoria/qualis/recursos", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ resourceId: id, sigla }) });
    if (r.ok) setGravados((g) => ({ ...g, [id]: sigla }));
  }
  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 space-y-2">
      <p className="text-xs text-gray-600">
        <b>Recursos apagados no Resource Guru</b> — continuam nos bookings antigos, mas sem nome. Diz quem eram para as sugestões não os perderem.
      </p>
      <div className="flex flex-wrap gap-3">
        {apagados.map((a) => (
          <div key={a.id} className="flex items-center gap-1.5 text-xs">
            <span className="text-gray-500">
              #{a.id} <span className="text-gray-400">({a.bookings} bookings)</span>
            </span>
            {gravados[a.id] ? (
              <span className="font-semibold" style={{ color: BRAND.teal }}>
                ✓ {gravados[a.id]}
              </span>
            ) : (
              <>
                <input
                  className="w-14 px-2 py-1 border border-gray-200 rounded-md"
                  placeholder={PALPITE_APAGADOS[a.id] ? `${PALPITE_APAGADOS[a.id]}?` : "sigla"}
                  value={valores[a.id] ?? ""}
                  onChange={(e) => setValores((v) => ({ ...v, [a.id]: e.target.value }))}
                />
                <button onClick={() => gravar(a.id)} className="px-2 py-1 rounded-md text-white" style={{ background: BRAND.teal }}>
                  {valores[a.id] ? "Gravar" : PALPITE_APAGADOS[a.id] ? `É ${PALPITE_APAGADOS[a.id]}` : "Gravar"}
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const vazio = { novoIdent: "", excluida: false, nps: "", formador: "", nota: "", mes: "", quem: "" };

export default function QualisPage() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pesquisa, setPesquisa] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [editar, setEditar] = useState<Linha | null>(null);
  const [adicionar, setAdicionar] = useState(false);
  const [form, setForm] = useState({ ...vazio, ident: "" });
  const [aGuardar, setAGuardar] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);
  const [sug, setSug] = useState<Sugestao | "a carregar" | null>(null);
  const [todas, setTodas] = useState<SugestoesTodas | "a carregar" | null>("a carregar");
  const [aValidar, setAValidar] = useState<Set<string>>(new Set());

  const carregar = useCallback(
    () =>
      fetch("/api/curadoria/qualis", { cache: "no-store" })
        .then(async (r) => {
          const j = await r.json();
          if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
          setDados(j);
          setErro(null);
        })
        .catch((e: Error) => setErro(e.message)),
    [],
  );
  useEffect(() => {
    fetch("/api/curadoria/qualis", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
        setDados(j);
      })
      .catch((e: Error) => setErro(e.message));
    // Sugestões de "quem deu?" para todas as turmas (relatório + Resource Guru) — pode demorar uns segundos.
    fetch("/api/curadoria/qualis/sugestoes", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setTodas(j.error ? null : j))
      .catch(() => setTodas(null));
  }, []);

  const sugDe = useMemo(() => {
    const m = new Map<string, SugestoesTodas["sugestoes"][string]>();
    if (todas && todas !== "a carregar") for (const [k, v] of Object.entries(todas.sugestoes)) m.set(comparavel(k), v);
    return m;
  }, [todas]);

  /** A melhor sugestão de "quem deu?" para uma linha: perguntas > relatório > Resource Guru. */
  const proposta = useCallback(
    // Confiança medida contra o "quem deu?" já preenchido na folha (27 nov 2026): relatório 81/83 certas,
    // Resource Guru 8/18 → as do RG ficam "a confirmar" e não entram no "Validar todas".
    (l: Linha): { siglas: string[]; fonte: string; confianca: "alta" | "baixa"; alternativas?: string[] } | null => {
      const perg = quemAuto(l);
      if (perg) return { siglas: perg.split(", "), fonte: "perguntas", confianca: "alta" };
      const s = sugDe.get(comparavel(l.ident));
      if (s?.relatorio?.siglas.length)
        return { siglas: s.relatorio.siglas, fonte: s.relatorio.fonte === "override" ? "relatório (à mão)" : "relatório", confianca: "alta" };
      if (s?.rg?.proposta.length) {
        const pesos = s.rg.candidatos.map((x) => `${x.sigla} ${Math.round(x.peso)}`).join(" · ");
        return {
          siglas: s.rg.proposta,
          fonte: `Resource Guru — ${s.rg.confianca === "provavel" ? "provável" : "dúvida"} (pontos: ${pesos})`,
          confianca: "baixa",
          alternativas: s.rg.confianca === "duvida" ? s.rg.candidatos.map((x) => x.sigla).filter((x) => !s.rg!.proposta.includes(x)).slice(0, 2) : [],
        };
      }
      return null;
    },
    [sugDe],
  );

  const linhas = useMemo<Linha[]>(() => {
    if (!dados) return [];
    const regraDe = new Map(dados.regras.map((r) => [r.ident, r]));
    const finalDe = new Map(dados.final.map((f) => [f.ident, f]));
    const out: Linha[] = dados.origem.map((o) => ({ ...o, regra: regraDe.get(o.ident) ?? null, final: finalDe.get(o.ident) ?? null }));
    const jaTem = new Set(out.map((l) => l.ident));
    // turmas que só existem por regra (manuais, ou destinos de uma renomeação sem respostas próprias)
    for (const f of dados.final)
      if (!jaTem.has(f.ident)) out.push({ ...f, regra: regraDe.get(f.ident) ?? null, final: f });
    for (const r of dados.regras)
      if (!jaTem.has(r.ident) && !finalDe.has(r.ident))
        out.push({ ident: r.ident, submissoes: 0, nps: null, formador: null, porFormador: {}, primeira: null, regra: r, final: null });
    return out.sort((a, b) => a.ident.localeCompare(b.ident, "pt"));
  }, [dados]);

  const porValidar = (l: Linha) => !l.regra?.quem && !l.regra?.excluida && !l.regra?.novoIdent && !!proposta(l);
  const visiveis = linhas.filter((l) => {
    if (pesquisa && !l.ident.toLowerCase().includes(pesquisa.toLowerCase())) return false;
    if (filtro === "porValidar") return porValidar(l);
    if (filtro === "regra") return !!l.regra;
    if (filtro === "excluidas") return !!l.regra?.excluida;
    if (filtro === "manuais") return !!l.regra?.manual;
    return true;
  });

  function abrirEditar(l: Linha) {
    const r = l.regra;
    setForm({
      ident: l.ident,
      novoIdent: r?.novoIdent ?? "",
      excluida: r?.excluida ?? false,
      nps: r?.nps != null ? String(r.nps).replace(".", ",") : "",
      formador: r?.formador != null ? String(r.formador).replace(".", ",") : "",
      nota: r?.nota ?? "",
      mes: r?.mes ? `${r.mes.slice(0, 4)}-${r.mes.slice(4)}` : "",
      quem: r?.quem ?? "",
    });
    setErroForm(null);
    setEditar(l);
    setSug("a carregar");
    fetch(`/api/curadoria/qualis/sugestao?ident=${encodeURIComponent(l.ident)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setSug(j.error ? null : j))
      .catch(() => setSug(null));
  }

  /** Liga/desliga uma sigla no "quem deu?" (ex.: "DS, GF"). */
  function alternarQuem(sigla: string) {
    const atual = form.quem.toUpperCase().split(/[\s,;/]+/).filter(Boolean);
    const nova = atual.includes(sigla) ? atual.filter((x) => x !== sigla) : [...atual, sigla];
    setForm({ ...form, quem: nova.join(", ") });
  }

  async function gravar(manual: boolean) {
    setAGuardar(true);
    setErroForm(null);
    try {
      const r = await fetch("/api/curadoria/qualis", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, manual }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      setEditar(null);
      setAdicionar(false);
      await carregar();
    } catch (e) {
      setErroForm((e as Error).message);
    } finally {
      setAGuardar(false);
    }
  }

  /** Grava o "quem deu?" de uma turma sem mexer no resto da regra que já tenha. */
  async function validar(l: Linha, siglas: string[]) {
    const r = l.regra;
    setAValidar((s) => new Set(s).add(l.ident));
    try {
      const res = await fetch("/api/curadoria/qualis", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ident: l.ident,
          novoIdent: r?.novoIdent ?? "",
          excluida: r?.excluida ?? false,
          manual: r?.manual ?? false,
          mes: r?.mes ?? "",
          nps: r?.nps ?? "",
          formador: r?.formador ?? "",
          nota: r?.nota ?? "",
          quem: siglas.join(", "),
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? `HTTP ${res.status}`);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setAValidar((s) => {
        const n = new Set(s);
        n.delete(l.ident);
        return n;
      });
    }
  }

  async function validarTodas() {
    for (const l of visiveis.filter(porValidar)) {
      const p = proposta(l);
      if (p && p.confianca === "alta") await validar(l, p.siglas);
    }
    await carregar();
  }

  async function repor(ident: string) {
    setAGuardar(true);
    try {
      await fetch("/api/curadoria/qualis", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ ident }) });
      setEditar(null);
      await carregar();
    } finally {
      setAGuardar(false);
    }
  }

  const contagem = {
    porValidar: linhas.filter(porValidar).length,
    regra: dados?.regras.length ?? 0,
    excluidas: dados?.regras.filter((r) => r.excluida).length ?? 0,
    manuais: dados?.regras.filter((r) => r.manual).length ?? 0,
  };

  const inp = "w-full px-3 py-2 text-sm border border-gray-200 rounded-lg";
  const btnPrim = "px-4 py-2 rounded-lg text-white text-sm font-medium disabled:opacity-40";
  const btnSec = "px-4 py-2 rounded-lg text-sm font-medium border border-gray-200 text-gray-600";

  const camposValores = (calc?: { nps: number | null; formador: number | null }) => (
    <div className="grid grid-cols-2 gap-3">
      <label className="text-xs text-gray-500">
        Recomendaria (0–5)
        <input className={inp} inputMode="decimal" value={form.nps} placeholder={calc ? `calculado: ${fmt(calc.nps)}` : "ex.: 4,6"} onChange={(e) => setForm({ ...form, nps: e.target.value })} />
      </label>
      <label className="text-xs text-gray-500">
        Formador (0–5)
        <input className={inp} inputMode="decimal" value={form.formador} placeholder={calc ? `calculado: ${fmt(calc.formador)}` : "ex.: 4,8"} onChange={(e) => setForm({ ...form, formador: e.target.value })} />
      </label>
    </div>
  );

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl font-bold" style={{ color: BRAND.teal }}>QUALIS</h1>
          <p className="text-sm text-gray-500">
            Turmas que vão para a folha <b>Cursos Todos</b>: corrigir o identificador, excluir, fixar valores ou adicionar à mão. O script da folha
            lê isto de hora a hora. As respostas nunca são alteradas.
          </p>
        </header>
        <div className="flex gap-2 flex-wrap">
          <DefinicoesTabs ativo="qualis" />
        </div>

        <section className="bg-white rounded-2xl border border-gray-100 p-5 space-y-4">
          <div className="flex items-center gap-2 flex-wrap">
            <input value={pesquisa} onChange={(e) => setPesquisa(e.target.value)} placeholder="Procurar turma…" className="px-3 py-2 text-sm border border-gray-200 rounded-lg w-64" />
            {(
              [
                ["todas", `Todas (${linhas.length})`],
                ["porValidar", todas === "a carregar" ? "Por validar (…)" : `Por validar (${contagem.porValidar})`],
                ["regra", `Com alteração (${contagem.regra})`],
                ["excluidas", `Excluídas (${contagem.excluidas})`],
                ["manuais", `Adicionadas à mão (${contagem.manuais})`],
              ] as [Filtro, string][]
            ).map(([f, nome]) => (
              <button
                key={f}
                onClick={() => setFiltro(f)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border"
                style={filtro === f ? { background: BRAND.teal, color: "white", borderColor: BRAND.teal } : { borderColor: "#e5e7eb", color: "#4b5563" }}
              >
                {nome}
              </button>
            ))}
            <div className="flex-1" />
            {filtro === "porValidar" && visiveis.some((l) => proposta(l)?.confianca === "alta") && (
              <button onClick={validarTodas} disabled={aValidar.size > 0} className={btnSec} style={{ borderColor: BRAND.teal, color: BRAND.teal }}>
                {aValidar.size > 0 ? "A validar…" : `✓ Validar as ${visiveis.filter((l) => proposta(l)?.confianca === "alta").length} sugestões seguras`}
              </button>
            )}
            <button
              onClick={() => {
                setForm({ ...vazio, ident: "" });
                setErroForm(null);
                setAdicionar(true);
              }}
              className={btnPrim}
              style={{ background: BRAND.teal }}
            >
              + Adicionar turma
            </button>
          </div>

          {erro && <p className="text-sm text-red-500">{erro}</p>}
          {todas && todas !== "a carregar" && !todas.rgLigado && (
            <p className="text-xs text-gray-400">Resource Guru não ligado — as sugestões vêm só das perguntas e do relatório.</p>
          )}
          {todas && todas !== "a carregar" && todas.apagados?.length > 0 && (
            <RecursosApagados apagados={todas.apagados} />
          )}
          {!dados && !erro && <p className="text-sm text-gray-400">A carregar…</p>}

          {dados && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-400 uppercase tracking-wide">
                    <th className="py-2 pr-3">Turma</th>
                    <th className="py-2 pr-3">1.ª resposta</th>
                    <th className="py-2 pr-3 text-right">Submissões</th>
                    <th className="py-2 pr-3 text-right">Recomendaria</th>
                    <th className="py-2 pr-3 text-right">Formador</th>
                    <th className="py-2 pr-3">Quem deu?</th>
                    <th className="py-2 pr-3">Estado</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {visiveis.map((l) => {
                    const r = l.regra;
                    const f = l.final;
                    const nps = f?.fixo?.nps ?? f?.nps ?? l.nps;
                    const formador = f?.fixo?.formador ?? f?.formador ?? l.formador;
                    const porF = Object.entries(f?.porFormador ?? l.porFormador ?? {});
                    return (
                      <tr key={l.ident} className="border-t border-gray-100 align-top" style={r?.excluida || r?.novoIdent ? { color: "#9ca3af" } : undefined}>
                        <td className="py-2 pr-3 font-mono text-xs">
                          {l.ident}
                          {f && f.juntou.length > 0 && <div className="text-gray-400 font-sans">+ respostas de {f.juntou.join(", ")}</div>}
                          {r?.nota && <div className="text-gray-400 font-sans italic">{r.nota}</div>}
                        </td>
                        <td className="py-2 pr-3 text-xs text-gray-500 whitespace-nowrap">{mesDe(f?.primeira ?? l.primeira)}</td>
                        <td className="py-2 pr-3 text-right">{f?.submissoes ?? l.submissoes}</td>
                        <td className="py-2 pr-3 text-right" style={f?.fixo?.nps != null ? { color: "#a3785f", fontWeight: 600 } : undefined}>
                          {r?.excluida || r?.novoIdent ? "—" : fmt(nps)}
                        </td>
                        <td className="py-2 pr-3 text-right" style={f?.fixo?.formador != null ? { color: "#a3785f", fontWeight: 600 } : undefined}>
                          {r?.excluida || r?.novoIdent ? "—" : fmt(formador)}
                          {!r?.excluida && !r?.novoIdent && f?.fixo?.formador == null && porF.length > 0 && (
                            <div className="text-xs text-gray-400 whitespace-nowrap">{porF.map(([n, m]) => `${n.split(" ")[0]} ${fmt(m)}`).join(" · ")}</div>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          {r?.excluida || r?.novoIdent ? (
                            "—"
                          ) : r?.quem ? (
                            <span className="font-semibold whitespace-nowrap" style={{ color: BRAND.teal }} title="Validado">
                              ✓ {r.quem}
                            </span>
                          ) : (() => {
                              const p = proposta(l);
                              if (!p) return <span className="text-xs text-gray-400">{todas === "a carregar" ? "…" : "—"}</span>;
                              return (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                                    <span style={{ color: p.confianca === "baixa" ? "#a3785f" : "#374151" }}>
                                      {p.siglas.join(", ")}
                                      {p.confianca === "baixa" ? " ?" : ""}
                                    </span>
                                    <button
                                      onClick={async () => {
                                        await validar(l, p.siglas);
                                        await carregar();
                                      }}
                                      title={p.confianca === "baixa" ? "Sugestão do Resource Guru — confirma antes" : undefined}
                                      disabled={aValidar.has(l.ident)}
                                      className="text-xs font-medium px-2 py-0.5 rounded-md text-white disabled:opacity-40"
                                      style={{ background: BRAND.teal }}
                                    >
                                      {aValidar.has(l.ident) ? "…" : "Validar"}
                                    </button>
                                    <button onClick={() => abrirEditar(l)} className="text-xs underline text-gray-400">
                                      outro
                                    </button>
                                  </div>
                                  {p.alternativas && p.alternativas.length > 0 && (
                                    <div className="flex items-center gap-1 text-xs text-gray-400">
                                      ou
                                      {p.alternativas.map((a) => (
                                        <button
                                          key={a}
                                          onClick={async () => {
                                            await validar(l, [a]);
                                            await carregar();
                                          }}
                                          className="px-1.5 py-0.5 rounded border border-gray-200 text-gray-600 hover:border-gray-400"
                                          title={`Validar ${a}`}
                                        >
                                          {a}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                  <div className="text-xs text-gray-400">sugestão: {p.fonte}</div>
                                </div>
                              );
                            })()}
                        </td>
                        <td className="py-2 pr-3 space-x-1">
                          {r?.excluida && <Badge cor="vermelho">excluída</Badge>}
                          {r?.novoIdent && <Badge cor="laranja">conta para {r.novoIdent}</Badge>}
                          {r?.manual && <Badge cor="teal">adicionada à mão</Badge>}
                          {f?.fixo && <Badge cor="laranja">valores fixos</Badge>}
                          {!r && <Badge cor="cinza">automática</Badge>}
                        </td>
                        <td className="py-2 text-right">
                          <button onClick={() => abrirEditar(l)} className="text-xs underline" style={{ color: BRAND.teal }}>
                            Editar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {visiveis.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-sm text-gray-400">
                        Nenhuma turma.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <datalist id="qualis-turmas">
        {linhas.map((l) => (
          <option key={l.ident} value={l.ident} />
        ))}
      </datalist>

      <Modal
        open={!!editar}
        onClose={() => setEditar(null)}
        title={editar?.ident}
        size="lg"
        footer={
          <>
            <button disabled={aGuardar} onClick={() => gravar(!!editar?.regra?.manual)} className={btnPrim} style={{ background: BRAND.teal }}>
              {aGuardar ? "A guardar…" : "Guardar"}
            </button>
            {editar?.regra && (
              <button disabled={aGuardar} onClick={() => repor(editar.ident)} className={btnSec}>
                {editar.regra.manual ? "Apagar turma" : "Repor (sem alterações)"}
              </button>
            )}
            <button onClick={() => setEditar(null)} className={btnSec}>
              Cancelar
            </button>
          </>
        }
      >
        {editar && (
          <div className="space-y-4 text-sm">
            <p className="text-xs text-gray-500">
              {editar.submissoes} submissões · Recomendaria {fmt(editar.nps)} · Formador {fmt(editar.formador)} (calculado das respostas)
            </p>
            <label className="block text-xs text-gray-500">
              Identificador correto — as respostas desta turma passam a contar para esta (deixa vazio para manter)
              <input className={`${inp} font-mono`} list="qualis-turmas" value={form.novoIdent} placeholder="ex.: CMP_GP P365 T2 out.25" onChange={(e) => setForm({ ...form, novoIdent: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={form.excluida} onChange={(e) => setForm({ ...form, excluida: e.target.checked })} />
              Excluir do QUALIS (o script apaga as linhas desta turma na folha)
            </label>
            <div>
              <p className="text-xs text-gray-500 mb-1">Valores fixos — substituem a média calculada (vazio = usar a média)</p>
              {camposValores({ nps: editar.nps, formador: editar.formador })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-gray-500">
                Quem deu? — uma linha por formador na folha
                <input className={inp} value={form.quem} placeholder={quemAuto(editar) || "ex.: DS, GF"} onChange={(e) => setForm({ ...form, quem: e.target.value })} />
              </label>
              {editar.regra?.manual && (
                <label className="text-xs text-gray-500">
                  Mês (OP_ID)
                  <input type="month" className={inp} value={form.mes} onChange={(e) => setForm({ ...form, mes: e.target.value })} />
                </label>
              )}
            </div>
            <SugestoesQuem
              perguntas={quemAuto(editar)}
              sug={sug}
              escolhidos={form.quem.toUpperCase().split(/[\s,;/]+/).filter(Boolean)}
              onAlternar={alternarQuem}
            />
            <label className="block text-xs text-gray-500">
              Nota (opcional)
              <input className={inp} value={form.nota} onChange={(e) => setForm({ ...form, nota: e.target.value })} />
            </label>
            {erroForm && <p className="text-xs text-red-500">{erroForm}</p>}
          </div>
        )}
      </Modal>

      <Modal
        open={adicionar}
        onClose={() => setAdicionar(false)}
        title="Adicionar turma"
        size="lg"
        footer={
          <>
            <button disabled={aGuardar || !form.ident.trim() || !form.mes} onClick={() => gravar(true)} className={btnPrim} style={{ background: BRAND.teal }}>
              {aGuardar ? "A guardar…" : "Adicionar"}
            </button>
            <button onClick={() => setAdicionar(false)} className={btnSec}>
              Cancelar
            </button>
          </>
        }
      >
        <div className="space-y-4 text-sm">
          <p className="text-xs text-gray-500">Para uma avaliação que não passou pelo Tally. Aparece na folha com o OP_ID do mês escolhido.</p>
          <label className="block text-xs text-gray-500">
            Identificador da turma
            <input className={`${inp} font-mono`} value={form.ident} placeholder="ex.: CFA EL T3 dez.26" onChange={(e) => setForm({ ...form, ident: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-gray-500">
              Mês (OP_ID)
              <input type="month" className={inp} value={form.mes} onChange={(e) => setForm({ ...form, mes: e.target.value })} />
            </label>
            <label className="text-xs text-gray-500">
              Quem deu? (iniciais)
              <input className={inp} value={form.quem} placeholder="ex.: GF ou DS, GF" onChange={(e) => setForm({ ...form, quem: e.target.value })} />
            </label>
          </div>
          {camposValores()}
          <label className="block text-xs text-gray-500">
            Nota (opcional)
            <input className={inp} value={form.nota} onChange={(e) => setForm({ ...form, nota: e.target.value })} />
          </label>
          {erroForm && <p className="text-xs text-red-500">{erroForm}</p>}
        </div>
      </Modal>
    </main>
  );
}
