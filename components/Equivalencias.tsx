"use client";

// Definições → Equivalências (ADR 0004): textos de perguntas diferentes (PT/EN, versões do form)
// que são a mesma métrica. Num relatório com ≥2 deles, as respostas juntam-se numa só barra /
// coluna / pergunta aberta (média de todas as respostas, n somado). Com um só, nada muda.

import { useCallback, useEffect, useMemo, useState } from "react";
import { BRAND } from "@/lib/brand";

type Idioma = "pt" | "en";

interface Membro {
  question: string;
  chave: string;
  idioma: Idioma;
}

interface Metrica {
  chave: string;
  tipo: "numerica" | "aberta";
  rotulo_pt: string | null;
  rotulo_en: string | null;
  titulo_pt: string | null;
  titulo_en: string | null;
  sort_order: number | null;
  membros: Membro[];
}

interface Conhecida {
  question: string;
  avaliacao: boolean;
  numerica: boolean;
  respostas: number;
  programas: string | null;
}

const post = (body: object) =>
  fetch("/api/curadoria/relatorio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

/** Palpite do idioma de um texto (o utilizador corrige no seletor). */
function palpiteIdioma(q: string): Idioma {
  return /\b(the|you|your|would|how|what|this|program|any|my|is|are|which)\b/i.test(q) && !/[ãõçáéíóú]/i.test(q) ? "en" : "pt";
}

const input = "w-full px-2 py-1 border border-gray-200 rounded text-sm";

export default function Equivalencias({ onAviso }: { onAviso: (s: string | null) => void }) {
  const [metricas, setMetricas] = useState<Metrica[] | null>(null);
  const [conhecidas, setConhecidas] = useState<Conhecida[]>([]);
  const [nova, setNova] = useState({ chave: "", tipo: "numerica" as Metrica["tipo"] });

  const carregar = useCallback(() => {
    fetch("/api/curadoria/relatorio?secao=equivalencias")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) return onAviso(d.error);
        setMetricas(d.metricas);
        setConhecidas(d.perguntas);
      });
  }, [onAviso]);
  useEffect(carregar, [carregar]);

  async function acao(body: object, msg: string) {
    const r = await post(body);
    if (r.error) return onAviso(r.error);
    onAviso(msg);
    carregar();
  }

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
        <p className="text-sm text-gray-600">
          Perguntas com textos diferentes que medem a <b>mesma coisa</b> (ex.: <i>TRAINER</i> do formulário EN e <i>FORMADOR</i> do PT). Quando um relatório
          tem respostas a dois ou mais textos da mesma métrica, juntam-se: uma só barra com a média de <b>todas</b> as respostas, uma só coluna na tabela
          individual, um só bloco de perguntas abertas. Relatórios com um só dos textos ficam iguais. Vale para todos os programas.
        </p>
        <p className="text-xs text-gray-500">
          Rótulos e títulos em PT e EN: usados conforme o idioma do relatório. Sem idioma escolhido, a métrica juntada aparece no idioma da maioria das
          respostas.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!nova.chave.trim()) return;
            acao({ acao: "metrica-guardar", chave: nova.chave, tipo: nova.tipo }, `Métrica "${nova.chave}" criada — acrescenta-lhe os textos.`);
            setNova({ chave: "", tipo: nova.tipo });
          }}
          className="flex gap-2 flex-wrap items-center"
        >
          <input value={nova.chave} onChange={(e) => setNova({ ...nova, chave: e.target.value })} placeholder="Nova métrica (ex.: trainer)" className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm w-64" />
          <select value={nova.tipo} onChange={(e) => setNova({ ...nova, tipo: e.target.value as Metrica["tipo"] })} className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm">
            <option value="numerica">numérica (gráfico)</option>
            <option value="aberta">aberta (texto)</option>
          </select>
          <button type="submit" disabled={!nova.chave.trim()} className="px-3 py-1.5 rounded-lg text-white text-sm font-medium disabled:opacity-40" style={{ background: BRAND.teal }}>
            Criar
          </button>
        </form>
      </section>

      {!metricas && <p className="text-xs text-gray-400">A carregar…</p>}
      {metricas && metricas.length === 0 && <p className="text-xs text-gray-400">Ainda não há equivalências.</p>}
      {metricas?.map((m) => (
        <CartaoMetrica key={m.chave} m={m} conhecidas={conhecidas} todas={metricas} acao={acao} />
      ))}
    </div>
  );
}

function CartaoMetrica({
  m,
  conhecidas,
  todas,
  acao,
}: {
  m: Metrica;
  conhecidas: Conhecida[];
  todas: Metrica[];
  acao: (body: object, msg: string) => Promise<void>;
}) {
  const [f, setF] = useState({
    chave: m.chave,
    tipo: m.tipo,
    rotulo_pt: m.rotulo_pt ?? "",
    rotulo_en: m.rotulo_en ?? "",
    titulo_pt: m.titulo_pt ?? "",
    titulo_en: m.titulo_en ?? "",
    ordem: m.sort_order?.toString() ?? "",
  });
  const [busca, setBusca] = useState("");
  const mudou =
    f.chave !== m.chave ||
    f.tipo !== m.tipo ||
    f.rotulo_pt !== (m.rotulo_pt ?? "") ||
    f.rotulo_en !== (m.rotulo_en ?? "") ||
    f.titulo_pt !== (m.titulo_pt ?? "") ||
    f.titulo_en !== (m.titulo_en ?? "") ||
    f.ordem !== (m.sort_order?.toString() ?? "");

  const respostasDe = useMemo(() => new Map(conhecidas.map((c) => [c.question, c])), [conhecidas]);
  const usadas = useMemo(() => new Map(todas.flatMap((x) => x.membros.map((mb) => [mb.question, x.chave] as const))), [todas]);
  const candidatas = useMemo(() => {
    const termos = busca.trim().toLowerCase();
    if (termos.length < 2) return [];
    return conhecidas.filter((c) => c.numerica === (m.tipo === "numerica") && !usadas.has(c.question) && c.question.toLowerCase().includes(termos)).slice(0, 12);
  }, [busca, conhecidas, usadas, m.tipo]);

  const guardar = () => {
    const ordem = f.ordem.trim() === "" ? null : Number(f.ordem);
    acao({ acao: "metrica-guardar", chaveAntiga: m.chave, ...f, ordem: Number.isFinite(ordem) ? ordem : null }, `Métrica "${f.chave}" guardada.`);
  };

  return (
    <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>
          {m.chave} <span className="text-xs font-normal normal-case text-gray-400">· {m.tipo === "numerica" ? "numérica" : "aberta"} · {m.membros.length} textos</span>
        </h2>
        <button onClick={() => acao({ acao: "metrica-apagar", chave: m.chave }, `Métrica "${m.chave}" apagada — as perguntas voltam a aparecer separadas.`)} className="text-xs text-gray-400 hover:text-red-600">
          apagar métrica
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-6 text-xs text-gray-500">
        <label className="sm:col-span-1">
          Chave
          <input className={input} value={f.chave} onChange={(e) => setF({ ...f, chave: e.target.value })} />
        </label>
        <label className="sm:col-span-1">
          Tipo
          <select className={input} value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as Metrica["tipo"] })}>
            <option value="numerica">numérica</option>
            <option value="aberta">aberta</option>
          </select>
        </label>
        <label className="sm:col-span-1">
          Rótulo PT
          <input className={input} value={f.rotulo_pt} onChange={(e) => setF({ ...f, rotulo_pt: e.target.value })} placeholder={m.tipo === "aberta" ? "—" : "FORMADOR"} />
        </label>
        <label className="sm:col-span-1">
          Rótulo EN
          <input className={input} value={f.rotulo_en} onChange={(e) => setF({ ...f, rotulo_en: e.target.value })} placeholder={m.tipo === "aberta" ? "—" : "TRAINER"} />
        </label>
        <label className="sm:col-span-1">
          Ordem
          <input className={input} value={f.ordem} onChange={(e) => setF({ ...f, ordem: e.target.value })} inputMode="numeric" />
        </label>
        <div className="sm:col-span-1 flex items-end">
          <button onClick={guardar} disabled={!mudou || !f.chave.trim()} className="w-full px-3 py-1.5 rounded-lg text-white text-sm font-medium disabled:opacity-40" style={{ background: BRAND.teal }}>
            Guardar
          </button>
        </div>
        <label className="sm:col-span-3">
          Título PT (texto completo)
          <input className={input} value={f.titulo_pt} onChange={(e) => setF({ ...f, titulo_pt: e.target.value })} placeholder="(o primeiro texto PT)" />
        </label>
        <label className="sm:col-span-3">
          Título EN (texto completo)
          <input className={input} value={f.titulo_en} onChange={(e) => setF({ ...f, titulo_en: e.target.value })} placeholder="(o primeiro texto EN)" />
        </label>
      </div>

      <ul className="divide-y divide-gray-100">
        {m.membros.map((mb) => (
          <li key={mb.question} className="flex items-start gap-3 py-1.5 text-sm">
            <select
              value={mb.idioma}
              onChange={(e) => acao({ acao: "equiv-add", chave: m.chave, question: mb.question, idioma: e.target.value }, "Idioma do texto mudado.")}
              className="px-1 py-0.5 border border-gray-200 rounded text-xs"
            >
              <option value="pt">PT</option>
              <option value="en">EN</option>
            </select>
            <span className="flex-1 min-w-0 text-gray-700">
              {mb.question}
              <span className="text-xs text-gray-400">
                {" "}
                · {respostasDe.get(mb.question)?.respostas ?? 0} respostas{respostasDe.get(mb.question)?.programas ? ` · ${respostasDe.get(mb.question)!.programas}` : ""}
              </span>
            </span>
            <button onClick={() => acao({ acao: "equiv-del", question: mb.question }, "Texto tirado da métrica.")} className="text-xs text-gray-400 hover:text-red-600">
              tirar
            </button>
          </li>
        ))}
      </ul>

      <div className="space-y-1">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Acrescentar texto: procurar nas perguntas dos dados…" className={input} />
        {candidatas.map((c) => (
          <button
            key={c.question}
            onClick={() => {
              acao({ acao: "equiv-add", chave: m.chave, question: c.question, idioma: palpiteIdioma(c.question) }, "Texto acrescentado — confirma o idioma (PT/EN).");
              setBusca("");
            }}
            className="block w-full text-left px-2 py-1 rounded hover:bg-gray-50 text-sm text-gray-700"
          >
            + {c.question}
            <span className="text-xs text-gray-400">
              {" "}
              · {c.avaliacao ? "avaliação" : "assessment"} · {c.respostas} respostas{c.programas ? ` · ${c.programas}` : ""}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
