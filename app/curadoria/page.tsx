"use client";

// Ecrã de curadoria / correção pontual — um só mecanismo de "por resolver" (decisão 4 do
// ticket 03, decisão do 08): identificador sem sigla/programa/turma, e formador/datas que o
// contrato não derivou. Uso interno M4T, sem autenticação (CLAUDE.md: sem multi-tenant).

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BRAND } from "@/lib/brand";
import Modal from "@/components/Modal";
import DefinicoesTabs from "@/components/DefinicoesTabs";

interface RespostaPorResolver {
  chave: string;
  clientRaw: string;
  formulario: string | null;
  submetidoEm: string | null;
  seccao: string | null;
  linhas: number;
  nome: string | null;
  sugestao: string | null; // identificador mais comum no mesmo formulário (±30 dias)
  sugestaoN: number;
}

interface IdentificadorData {
  respostas: RespostaPorResolver[];
  totalLinhas: number;
  conhecidos: { sigla: string; programa: string; turma: string }[];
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

/** "ESTEVE P365 T3 mai.26" → sigla, programa, turma (o resto). */
function partirIdentificador(s: string): { sigla: string; programa: string; turma: string } | null {
  const partes = s.trim().split(/\s+/);
  if (partes.length < 3) return null;
  return { sigla: partes[0], programa: partes[1], turma: partes.slice(2).join(" ") };
}

interface Proposta {
  sigla: string;
  programa: string;
  turma: string;
}

interface RegrasData {
  malformados: { clientRaw: string; respostas: number; formularios: string | null; proposta: Proposta }[];
  regras: (Proposta & { clientRaw: string; respostas: number; confirmadaEm: string })[];
}

/** Uma proposta de regra: o sistema preenche o que conseguiu deduzir, o Gonçalo corrige e confirma. */
function PropostaRegra({
  m,
  onConfirmar,
}: {
  m: RegrasData["malformados"][number];
  onConfirmar: (clientRaw: string, p: Proposta) => Promise<void>;
}) {
  const [p, setP] = useState<Proposta>(m.proposta);
  const [aGuardar, setAGuardar] = useState(false);
  const completa = p.sigla.trim() && p.programa.trim() && p.turma.trim() && !/\s/.test(p.sigla.trim() + p.programa.trim());
  const campo = (k: keyof Proposta, ph: string, lista: string) => (
    <input
      value={p[k]}
      list={lista}
      onChange={(e) => setP({ ...p, [k]: e.target.value })}
      placeholder={ph}
      className="w-32 px-2 py-1 text-sm border border-gray-200 rounded-lg font-mono"
      style={!p[k].trim() ? { borderColor: "#e5b4b4" } : undefined}
    />
  );
  return (
    <tr className="border-t border-gray-100">
      <td className="py-1.5 pr-4 font-mono text-xs text-gray-700">{m.clientRaw}</td>
      <td className="py-1.5 pr-4 text-xs text-gray-500">
        {m.respostas} resposta{m.respostas > 1 ? "s" : ""}
        {m.formularios && <div className="text-gray-400">{m.formularios}</div>}
      </td>
      <td className="py-1.5 pr-2">{campo("sigla", "sigla", "regra-siglas")}</td>
      <td className="py-1.5 pr-2">{campo("programa", "programa", "regra-programas")}</td>
      <td className="py-1.5 pr-2">{campo("turma", "turma (ex.: T1 jun. 26)", "regra-turmas")}</td>
      <td className="py-1.5">
        <button
          disabled={!completa || aGuardar}
          onClick={async () => {
            setAGuardar(true);
            await onConfirmar(m.clientRaw, p);
            setAGuardar(false);
          }}
          className="px-3 py-1 rounded-lg text-white text-xs font-medium disabled:opacity-40 whitespace-nowrap"
          style={{ background: BRAND.teal }}
        >
          {aGuardar ? "A aplicar…" : "Confirmar regra"}
        </button>
      </td>
    </tr>
  );
}

function RegrasClient({ conhecidos, onAplicada }: { conhecidos: IdentificadorData["conhecidos"]; onAplicada: () => void }) {
  const [data, setData] = useState<RegrasData | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [verRegras, setVerRegras] = useState(false);

  function carregar() {
    fetch("/api/curadoria/regras")
      .then((r) => r.json())
      .then((d) => (d.error ? setErro(d.error) : (setData(d), setErro(null))))
      .catch(() => setErro("Erro ao carregar regras."));
  }
  useEffect(carregar, []);

  async function enviar(method: "POST" | "DELETE", body: object) {
    try {
      const r = await fetch("/api/curadoria/regras", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      carregar();
      onAplicada();
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  if (!data || (data.malformados.length === 0 && data.regras.length === 0)) return erro ? <p className="text-red-500 text-xs">{erro}</p> : null;
  const uniq = (xs: string[]) => [...new Set(xs)].sort();
  return (
    <div className="rounded-lg border border-gray-100 p-3 space-y-2" style={{ background: "#fafbfb" }}>
      <div className="flex items-center gap-3 flex-wrap">
        <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>?client= mal formado — regras a confirmar</h3>
        {data.regras.length > 0 && (
          <button onClick={() => setVerRegras((v) => !v)} className="text-xs underline text-gray-500">
            {verRegras ? "esconder" : "ver"} {data.regras.length} regra{data.regras.length > 1 ? "s" : ""} confirmada{data.regras.length > 1 ? "s" : ""}
          </button>
        )}
      </div>
      <p className="text-xs text-gray-500">
        O <code>?client=</code> veio preenchido mas não no formato <code>SIGLA PROGRAMA TURMA</code>. O sistema propõe a tradução; ao confirmares, a regra
        aplica-se a todas as respostas com esse <code>?client=</code> — as de agora e as que o Tally trouxer depois.
      </p>
      {erro && <p className="text-red-500 text-xs">{erro}</p>}
      {data.malformados.length === 0 ? (
        <p className="text-xs text-gray-400">Nenhum ?client= mal formado por confirmar.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-400 uppercase tracking-wide">
              <th className="py-1 pr-4">?client=</th>
              <th className="py-1 pr-4">Respostas</th>
              <th className="py-1 pr-2">Sigla</th>
              <th className="py-1 pr-2">Programa</th>
              <th className="py-1 pr-2">Turma</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.malformados.map((m) => (
              <PropostaRegra
                key={m.clientRaw}
                m={m}
                onConfirmar={(clientRaw, p) => enviar("POST", { clientRaw, ...p })}
              />
            ))}
          </tbody>
        </table>
      )}
      {verRegras && (
        <table className="w-full text-xs">
          <tbody>
            {data.regras.map((g) => (
              <tr key={g.clientRaw} className="border-t border-gray-100">
                <td className="py-1 pr-4 font-mono text-gray-600">{g.clientRaw}</td>
                <td className="py-1 pr-4 text-gray-700">
                  → <b>{g.sigla} {g.programa} {g.turma}</b>
                </td>
                <td className="py-1 pr-4 text-gray-400">
                  {g.respostas} respostas · confirmada {fmtData(g.confirmadaEm)}
                </td>
                <td className="py-1 text-right">
                  <button onClick={() => enviar("DELETE", { clientRaw: g.clientRaw })} className="underline text-gray-500">
                    retirar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <datalist id="regra-siglas">{uniq(conhecidos.map((c) => c.sigla)).map((v) => <option key={v} value={v} />)}</datalist>
      <datalist id="regra-programas">{uniq(conhecidos.map((c) => c.programa)).map((v) => <option key={v} value={v} />)}</datalist>
      <datalist id="regra-turmas">{uniq(conhecidos.map((c) => c.turma)).map((v) => <option key={v} value={v} />)}</datalist>
    </div>
  );
}

function IdentificadorSection() {
  const [data, setData] = useState<IdentificadorData | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState("");
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [aAtribuir, setAAtribuir] = useState(false);
  const [identificador, setIdentificador] = useState("");
  const [aGuardar, setAGuardar] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  function carregar() {
    fetch("/api/curadoria/identificador")
      .then((r) => r.json())
      .then((d) => (d.error ? setErro(d.error) : (setData(d), setErro(null))))
      .catch(() => setErro("Erro ao carregar."));
  }

  useEffect(carregar, []);

  const visiveis = (data?.respostas ?? []).filter((r) => {
    const q = filtro.trim().toLowerCase();
    return !q || [r.formulario, r.nome, r.clientRaw].some((v) => v?.toLowerCase().includes(q));
  });
  const todasVisiveisMarcadas = visiveis.length > 0 && visiveis.every((r) => selecionadas.includes(r.chave));
  const partes = partirIdentificador(identificador);

  /** Atribui respostas a um identificador completo ("SIGLA PROG TURMA"). */
  async function atribuir(chaves: string[], ident: string) {
    const p = partirIdentificador(ident);
    if (!p || chaves.length === 0) return;
    setAGuardar(true);
    try {
      const r = await fetch("/api/curadoria/identificador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chaves, ...p }),
      });
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      setAviso(`${d.respostas} resposta${d.respostas > 1 ? "s" : ""} atribuída${d.respostas > 1 ? "s" : ""} a ${p.sigla} ${p.programa} ${p.turma}.`);
      setAAtribuir(false);
      setSelecionadas((s) => s.filter((c) => !chaves.includes(c)));
      setIdentificador("");
      carregar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setAGuardar(false);
    }
  }

  const guardar = () => atribuir(selecionadas, identificador);

  return (
    <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>Respostas sem identificador</h2>
        {data && <span className="text-xs text-gray-400">{data.respostas.length} respostas · {data.totalLinhas} linhas</span>}
      </div>
      <p className="text-xs text-gray-500">
        Respostas que chegaram do Tally com o <code>?client=</code> vazio ou ilegível. Cada atribuição fica registada e é reaplicada sempre que o Tally é lido
        de novo — não se perde.
      </p>
      {erro && <p className="text-red-500 text-xs">{erro}</p>}
      {aviso && (
        <p className="text-xs" style={{ color: BRAND.teal }}>
          {aviso}
        </p>
      )}
      {!data && !erro && <p className="text-xs text-gray-400">A carregar…</p>}
      {data && <RegrasClient conhecidos={data.conhecidos} onAplicada={carregar} />}
      {data && data.respostas.length === 0 && <p className="text-xs text-gray-400">Nada por resolver.</p>}
      {data && data.respostas.length > 0 && (
        <>
          <div className="flex items-center gap-3 flex-wrap">
            <input
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder="Filtrar por formulário, participante…"
              className="w-72 px-2 py-1.5 text-sm border border-gray-200 rounded-lg"
            />
            <button
              onClick={() => setAAtribuir(true)}
              disabled={selecionadas.length === 0}
              className="px-3 py-1.5 rounded-lg text-white text-sm font-medium disabled:opacity-40"
              style={{ background: BRAND.teal }}
            >
              Atribuir {selecionadas.length > 0 ? `${selecionadas.length} selecionada${selecionadas.length > 1 ? "s" : ""}` : ""}
            </button>
          </div>
          <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="text-left text-xs text-gray-400 uppercase tracking-wide">
                  <th className="py-1 pr-2">
                    <input
                      type="checkbox"
                      checked={todasVisiveisMarcadas}
                      onChange={() =>
                        setSelecionadas((s) =>
                          todasVisiveisMarcadas ? s.filter((c) => !visiveis.some((v) => v.chave === c)) : [...new Set([...s, ...visiveis.map((v) => v.chave)])],
                        )
                      }
                    />
                  </th>
                  <th className="py-1 pr-4">Data</th>
                  <th className="py-1 pr-4">Formulário</th>
                  <th className="py-1 pr-4">Participante</th>
                  <th className="py-1 pr-4">Secção</th>
                  <th className="py-1 pr-4">?client=</th>
                  <th className="py-1 pr-4">Sugestão</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((r) => (
                  <tr
                    key={r.chave}
                    className="border-t border-gray-100 cursor-pointer hover:bg-gray-50"
                    onClick={() => setSelecionadas((s) => (s.includes(r.chave) ? s.filter((c) => c !== r.chave) : [...s, r.chave]))}
                  >
                    <td className="py-1.5 pr-2">
                      <input type="checkbox" readOnly checked={selecionadas.includes(r.chave)} className="pointer-events-none" />
                    </td>
                    <td className="py-1.5 pr-4 text-gray-600 whitespace-nowrap">{fmtData(r.submetidoEm)}</td>
                    <td className="py-1.5 pr-4 text-gray-700">{r.formulario ?? "—"}</td>
                    <td className="py-1.5 pr-4 text-gray-700">{r.nome ?? <span className="text-gray-400">sem nome</span>}</td>
                    <td className="py-1.5 pr-4 text-gray-500 text-xs">{r.seccao ?? "—"}</td>
                    <td className="py-1.5 pr-4 text-gray-500 font-mono text-xs">{r.clientRaw}</td>
                    <td className="py-1.5 pr-4 text-xs whitespace-nowrap">
                      {r.sugestao ? (
                        <>
                          <span className="text-gray-700" title={`${r.sugestaoN} respostas do mesmo formulário (±30 dias)`}>
                            {r.sugestao}
                          </span>{" "}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              atribuir([r.chave], r.sugestao!);
                            }}
                            className="underline"
                            style={{ color: BRAND.teal }}
                          >
                            usar
                          </button>
                        </>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal
        open={aAtribuir}
        onClose={() => setAAtribuir(false)}
        title={`Atribuir ${selecionadas.length} resposta${selecionadas.length > 1 ? "s" : ""}`}
        footer={
          <button
            onClick={guardar}
            disabled={aGuardar || !partes}
            className="px-3 py-1.5 rounded-lg text-white text-sm font-medium disabled:opacity-40"
            style={{ background: BRAND.teal }}
          >
            {aGuardar ? "A guardar…" : "Atribuir"}
          </button>
        }
      >
        <div className="space-y-2">
          <label className="block text-xs text-gray-500">
            Identificador completo
            <input
              list="identificadores"
              autoFocus
              value={identificador}
              onChange={(e) => setIdentificador(e.target.value)}
              placeholder="ex.: ESTEVE P365 T3 mai.26"
              className="mt-1 w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm"
            />
          </label>
          <datalist id="identificadores">
            {data?.conhecidos.map((c) => {
              const v = `${c.sigla} ${c.programa} ${c.turma}`;
              return <option key={v} value={v} />;
            })}
          </datalist>
          <p className="text-xs text-gray-400">
            {partes ? (
              <>
                Cliente <b>{partes.sigla.toUpperCase()}</b> · programa <b>{partes.programa.toUpperCase()}</b> · turma <b>{partes.turma}</b>
              </>
            ) : (
              "Cliente, programa e turma, separados por espaço."
            )}
          </p>
        </div>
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
  const [lista, setLista] = useState<{ sigla: string; nome: string | null }[]>([]);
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
  useEffect(() => {
    fetch("/api/formadores")
      .then((r) => r.json())
      .then((d) => setLista(d.formadores ?? []))
      .catch(() => {});
  }, []);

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
              <select value={formador} onChange={(e) => setFormador(e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm bg-white">
                <option value="">— por confirmar —</option>
                {lista.map((f) => (
                  <option key={f.sigla} value={f.sigla} title={f.nome ?? undefined}>
                    {f.sigla}
                  </option>
                ))}
                {formador && !lista.some((f) => f.sigla === formador) && <option value={formador}>{formador}</option>}
              </select>
              <span className="block mt-1 text-[11px] text-gray-400">
                Falta alguém? Acrescenta em <a href="/definicoes" className="underline">Definições → Formadores</a>.
              </span>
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

/** Ligações: Resource Guru (para sugerir formador) e leitura do Tally (corre sozinha todos os
 * dias às 06:30 UTC; o botão força uma leitura agora). */
function LigacoesSection() {
  const [rg, setRg] = useState<{ configurado: boolean; ligado: boolean; expira: string | null } | null>(null);
  const [tally, setTally] = useState<string | null>(null);
  const [aLer, setALer] = useState(false);
  const params = useSearchParams();
  const retorno =
    params.get("rg") === "ligado" ? "Resource Guru ligado." : params.get("rg") === "erro" ? `Erro ao ligar ao Resource Guru: ${params.get("msg") ?? ""}` : null;

  useEffect(() => {
    fetch("/api/auth/resourceguru/estado")
      .then((r) => r.json())
      .then((d) => !d.error && setRg(d))
      .catch(() => {});
  }, []);

  async function lerTally() {
    setALer(true);
    setTally(null);
    try {
      const r = await fetch("/api/ingest/tally").then((res) => res.json());
      if (r.error) throw new Error(r.error);
      setTally(
        `${r.dryRun ? "Simulação (ingestão desligada) — " : ""}${r.formsProcessed} formulários, ${r.submissoesAposCorte ?? r.submissionsAposCorte} respostas novas, ${r.rowsWritten} linhas gravadas${r.rowsPendentesPorResolver ? `, ${r.rowsPendentesPorResolver} sem identificador` : ""}${r.submissoesRemovidas?.length ? `, ${r.submissoesRemovidas.length} apagadas no Tally retiradas` : ""}${r.avisosEspelho?.length ? ` · ${r.avisosEspelho.length} avisos (limpeza travada)` : ""}${r.errors?.length ? ` · ${r.errors.length} erros` : ""}.`,
      );
    } catch (e) {
      setTally(`Erro: ${(e as Error).message}`);
    } finally {
      setALer(false);
    }
  }

  return (
    <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
      <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>Ligações</h2>
      <div className="flex items-center justify-between gap-3 flex-wrap text-sm">
        <span className="text-gray-700">
          <b>Resource Guru</b> (sugestão de formador) —{" "}
          {!rg ? "a verificar…" : !rg.configurado ? "credenciais em falta" : rg.ligado ? "ligado" : "não ligado"}
        </span>
        {rg?.configurado && (
          <a href="/api/auth/resourceguru" className="text-xs font-medium px-2 py-1 rounded-lg text-white" style={{ background: BRAND.teal }}>
            {rg.ligado ? "Ligar de novo" : "Ligar ao Resource Guru"}
          </a>
        )}
      </div>
      {retorno && <p className="text-xs" style={{ color: BRAND.teal }}>{retorno}</p>}
      <div className="flex items-center justify-between gap-3 flex-wrap text-sm">
        <span className="text-gray-700">
          <b>Tally</b> — lido automaticamente todos os dias às 06:30 (UTC)
        </span>
        <button
          onClick={lerTally}
          disabled={aLer}
          className="text-xs font-medium px-2 py-1 rounded-lg border disabled:opacity-50"
          style={{ borderColor: BRAND.teal, color: BRAND.teal }}
        >
          {aLer ? "A ler o Tally…" : "Ler o Tally agora"}
        </button>
      </div>
      {tally && <p className="text-xs text-gray-600">{tally}</p>}
      <Verificacao />
    </section>
  );
}

interface VerificacaoData {
  cutoff: string | null;
  totais: { tally: number; naBase: number; vazias: number; emFalta: number; incompletas: number; semIdentificador: number; semSeccao: number; respostasIgnoradas: number };
  porForm: {
    form: string;
    tally: number;
    naBase: number;
    vazias: number;
    emFalta: string[];
    incompletas: number;
    semIdentificador: number;
    respostasIgnoradas: number;
    tiposIgnorados: string[];
  }[];
  exemplo: {
    form: string;
    submissionId: string;
    submittedAt: string;
    clientRaw: string | null;
    respostasNoTally: number;
    naBase: boolean;
    linhasNaBase: number;
    identificador: string | null;
    relatorio: string | null;
  } | null;
}

/** Tally → ReportStudio: as respostas do Tally (desde a data de corte) estão todas na base? */
function Verificacao() {
  const [v, setV] = useState<VerificacaoData | null>(null);
  const [aVerificar, setAVerificar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function verificar() {
    setAVerificar(true);
    setErro(null);
    try {
      const r = await fetch("/api/verificacao/tally").then((res) => res.json());
      if (r.error) throw new Error(r.error);
      setV(r);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setAVerificar(false);
    }
  }

  const ok = v && v.totais.emFalta === 0 && v.totais.incompletas === 0 && v.totais.respostasIgnoradas === 0 && v.totais.semSeccao === 0;
  return (
    <div className="border-t border-gray-100 pt-3 space-y-2">
      <div className="flex items-center justify-between gap-3 flex-wrap text-sm">
        <span className="text-gray-700">
          <b>Confirmar que nenhuma resposta do Tally se perdeu</b>
          <span className="block text-xs text-gray-500">
            Compara, formulário a formulário, as respostas que estão no Tally com as que chegaram aqui e aparecem nos relatórios.
          </span>
        </span>
        <button onClick={verificar} disabled={aVerificar} className="text-xs font-medium px-2 py-1 rounded-lg border disabled:opacity-50" style={{ borderColor: BRAND.teal, color: BRAND.teal }}>
          {aVerificar ? "A verificar (≈30 s)…" : "Verificar agora"}
        </button>
      </div>
      {erro && <p className="text-xs text-red-500">{erro}</p>}
      {v && (
        <div className="space-y-2 text-xs text-gray-600">
          <p style={{ color: ok ? BRAND.teal : "#b54747" }}>
            {ok ? "✓ Nada perdido." : "⚠ Há diferenças — ver tabela."} Desde {v.cutoff ? fmtData(v.cutoff) : "o início"}: {v.totais.tally} respostas no Tally ·{" "}
            {v.totais.naBase} no ReportStudio · {v.totais.vazias} vazias (sem respostas) · {v.totais.emFalta} em falta · {v.totais.incompletas} incompletas ·{" "}
            {v.totais.respostasIgnoradas} respostas de tipos não lidos · {v.totais.semSeccao} sem secção (não aparecem no relatório) · {v.totais.semIdentificador} sem identificador (fila em cima).
          </p>
          {v.exemplo && (
            <p>
              <b>Exemplo — a resposta mais recente:</b> {v.exemplo.form}, {new Date(v.exemplo.submittedAt).toLocaleString("pt-PT", { timeZone: "Europe/Lisbon" })} (
              <code>{v.exemplo.submissionId}</code>, ?client= {v.exemplo.clientRaw ?? "vazio"}) — {v.exemplo.respostasNoTally} respostas no Tally,{" "}
              {v.exemplo.linhasNaBase} no ReportStudio
              {v.exemplo.identificador ? (
                <>
                  , em <b>{v.exemplo.identificador}</b>
                  {v.exemplo.relatorio && (
                    <>
                      {" "}
                      ·{" "}
                      <a href={v.exemplo.relatorio} className="underline" style={{ color: BRAND.teal }}>
                        abrir relatório
                      </a>
                    </>
                  )}
                </>
              ) : (
                " — sem identificador: atribuir na fila em cima"
              )}
              .
            </p>
          )}
          <table className="w-full">
            <thead>
              <tr className="text-left text-gray-400 uppercase tracking-wide">
                <th className="py-1 pr-2">Formulário</th>
                <th className="py-1 pr-2">Tally</th>
                <th className="py-1 pr-2">No RS</th>
                <th className="py-1 pr-2">Vazias</th>
                <th className="py-1 pr-2">Em falta</th>
                <th className="py-1 pr-2">Sem id.</th>
                <th className="py-1">Tipos não lidos</th>
              </tr>
            </thead>
            <tbody>
              {v.porForm.map((f) => (
                <tr key={f.form} className="border-t border-gray-100">
                  <td className="py-1 pr-2">{f.form}</td>
                  <td className="py-1 pr-2">{f.tally}</td>
                  <td className="py-1 pr-2">{f.naBase}</td>
                  <td className="py-1 pr-2">{f.vazias}</td>
                  <td className="py-1 pr-2" style={f.emFalta.length ? { color: "#b54747", fontWeight: 600 } : undefined}>
                    {f.emFalta.length}
                  </td>
                  <td className="py-1 pr-2">{f.semIdentificador}</td>
                  <td className="py-1">{f.respostasIgnoradas ? `${f.respostasIgnoradas} (${f.tiposIgnorados.join(", ")})` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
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
        </header>
        <div className="flex gap-2 flex-wrap">
          <DefinicoesTabs ativo="curadoria" />
        </div>
        <Suspense>
          <LigacoesSection />
        </Suspense>
        <IdentificadorSection />
        <FormadoresSection />
      </div>
    </main>
  );
}
