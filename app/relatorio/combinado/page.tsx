"use client";

// Relatório combinado (ADR 0003): vários programas do mesmo cliente num só deck.
//   capa geral (cliente, programas, scope de todas as turmas)
//   → por programa, pela ordem da URL: o bloco igual ao relatório individual sem capa nem fim
//     (tabelas individuais, banner com o scope e os trainers do programa, secções)
//   → uma só página final.
// Cada bloco é um <ProgramaDeck> e lê/grava as edições no scope do SEU programa (o mesmo do
// relatório individual). A capa e o fim gerais gravam no scope "__combinado__". Export = o deck
// inteiro num só PDF/PPTX.
// URL: ?sigla=CTW&p=CIO:T8 set. 26&p=DC&… — formato em lib/combinado.ts.

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Modal from "@/components/Modal";
import ProgramaDeck, { Btn, PageRow, type ProgramaDeckEstado, type ProgramaDeckHandle } from "@/components/report/ProgramaDeck";
import { DeckEditContext, EndPage, HeroPage } from "@/components/report/DeckPages";
import { BRAND } from "@/lib/brand";
import { nomeFicheiroCombinado, scopeTemporal } from "@/lib/report-deck";
import { exportDeckPdf, exportDeckPptx } from "@/lib/export";
import { EDITS_VAZIAS, assinaturaEdits, recolherTextos, type ReportEdits, type TextoEditado } from "@/lib/report-edits";
import { PROGRAMA_COMBINADO, lerBlocos, prefixoBloco, separarPrefixo, turmasDoScopeCombinado } from "@/lib/combinado";

const SO_GERAL = (key: string) => key.startsWith("hero:") || key.startsWith("end:");

function CombinadoConteudo() {
  const params = useSearchParams();
  const sigla = params.get("sigla");
  const psKey = params.getAll("p").join("\n");
  const blocos = useMemo(() => lerBlocos(psKey ? psKey.split("\n") : []), [psKey]);

  const [modo, setModo] = useState<"editado" | "original">("editado");
  const original = modo === "original";
  const [estados, setEstados] = useState<Record<number, ProgramaDeckEstado>>({});
  const blocosRef = useRef<(ProgramaDeckHandle | null)[]>([]);
  const deckRef = useRef<HTMLDivElement>(null);
  const [exportando, setExportando] = useState<"pdf" | "pptx" | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmarApagar, setConfirmarApagar] = useState<string | null>(null);
  // Programas como secções colapsáveis: começam fechados (vê-se a lista de programas logo).
  const [abertos, setAbertos] = useState<ReadonlySet<number>>(new Set());
  const alternarBloco = useCallback((i: number) => setAbertos((s) => {
    const n = new Set(s);
    if (n.has(i)) n.delete(i);
    else n.add(i);
    return n;
  }), []);

  // ── edições da capa/fim gerais (scope __combinado__) ─────────────────────────────────
  const scopeGeral = useMemo(() => ({ programa: PROGRAMA_COMBINADO, turmas: turmasDoScopeCombinado(blocos) }), [blocos]);
  const [geralCarregado, setGeralCarregado] = useState(false);
  const [textosGeral, setTextosGeral] = useState<Record<string, TextoEditado>>({});
  const [apagadasGeral, setApagadasGeral] = useState<Set<string>>(new Set());
  const [aGuardarGeral, setAGuardarGeral] = useState(false);
  const ultimaAssinatura = useRef(assinaturaEdits(EDITS_VAZIAS));
  const aGuardarRef = useRef(false);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!sigla || blocos.length === 0) return;
    const qs = new URLSearchParams({ sigla, programa: scopeGeral.programa });
    scopeGeral.turmas.forEach((t) => qs.append("turma", t));
    fetch(`/api/report/edits?${qs}`)
      .then((r) => r.json())
      .then((ed) => {
        if (ed?.error) return setErro(ed.error);
        if (ed) {
          const e = ed.edits as ReportEdits;
          setTextosGeral(e.textos);
          setApagadasGeral(new Set(e.apagadas));
          ultimaAssinatura.current = assinaturaEdits(e);
        }
        setGeralCarregado(true);
      })
      .catch(() => setErro("Erro ao carregar as edições da capa."));
  }, [sigla, blocos.length, scopeGeral]);

  function lerEditsGeral(): ReportEdits {
    const deck = deckRef.current;
    const textos = deck ? Object.fromEntries(Object.entries(recolherTextos(deck)).filter(([k]) => SO_GERAL(k))) : textosGeral;
    return { ...EDITS_VAZIAS, textos, apagadas: [...apagadasGeral] };
  }

  async function guardarGeral(keepalive = false): Promise<boolean> {
    if (!sigla || !geralCarregado || original || !deckRef.current) return true;
    if (autoTimer.current) {
      clearTimeout(autoTimer.current);
      autoTimer.current = null;
    }
    if (aGuardarRef.current && !keepalive) return true;
    const edits = lerEditsGeral();
    const assinatura = assinaturaEdits(edits);
    if (assinatura === ultimaAssinatura.current) return true;
    aGuardarRef.current = true;
    setAGuardarGeral(true);
    try {
      const r = await fetch("/api/report/edits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sigla, programa: scopeGeral.programa, turmas: scopeGeral.turmas, edits }),
        keepalive,
      }).then((res) => res.json());
      if (r.error) throw new Error(r.error);
      ultimaAssinatura.current = assinatura;
      return true;
    } catch (e) {
      console.error(e);
      setErro("Erro ao guardar as edições da capa/fim.");
      return false;
    } finally {
      aGuardarRef.current = false;
      setAGuardarGeral(false);
    }
  }
  const guardarGeralRef = useRef(guardarGeral);
  useEffect(() => {
    guardarGeralRef.current = guardarGeral;
  });
  const agendarGeral = (ms: number) => {
    if (autoTimer.current) clearTimeout(autoTimer.current);
    autoTimer.current = setTimeout(() => void guardarGeralRef.current(), ms);
  };

  // Apagar/repor capa ou fim → gravar; texto escrito em qualquer sítio do deck → gravar a capa/fim
  // (só grava se a capa/fim mudaram; os blocos tratam dos seus).
  useEffect(() => {
    if (geralCarregado && !original) agendarGeral(800);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apagadasGeral]);
  useEffect(() => {
    const deck = deckRef.current;
    if (!deck || !geralCarregado || original) return;
    const aoEscrever = () => agendarGeral(2000);
    const aoSair = () => agendarGeral(300);
    deck.addEventListener("input", aoEscrever);
    deck.addEventListener("focusout", aoSair);
    const aoEsconder = () => document.visibilityState === "hidden" && void guardarGeralRef.current(true);
    document.addEventListener("visibilitychange", aoEsconder);
    return () => {
      deck.removeEventListener("input", aoEscrever);
      deck.removeEventListener("focusout", aoSair);
      document.removeEventListener("visibilitychange", aoEsconder);
      if (autoTimer.current) void guardarGeralRef.current(true);
    };
  }, [geralCarregado, original]);

  // ── estado dos blocos ────────────────────────────────────────────────────────────────
  // Um callback estável por bloco (o ProgramaDeck reporta sempre que muda).
  const onEstados = useMemo(
    () => blocos.map((_, i) => (e: ProgramaDeckEstado) => setEstados((s) => (s[i] === e ? s : { ...s, [i]: e }))),
    [blocos],
  );
  const turmasInfoTodas = blocos.flatMap((_, i) => estados[i]?.data?.turmasInfo ?? []);
  const todosCarregados = blocos.length > 0 && blocos.every((_, i) => estados[i]?.data || estados[i]?.erro);
  const respostas = blocos.reduce((n, _, i) => n + (estados[i]?.data?.responseCountGlobal ?? 0), 0);
  const nTurmas = blocos.reduce((n, _, i) => n + (estados[i]?.data?.turmas.length ?? 0), 0);
  // Capa/fim gerais: em inglês só se todos os programas estiverem em inglês (ADR 0004).
  const idiomaGeral = blocos.length > 0 && blocos.every((_, i) => estados[i]?.idioma === "en") ? "en" : "pt";
  const aGuardar = aGuardarGeral || blocos.some((_, i) => estados[i]?.aGuardar);

  const alternarOriginal = useCallback(() => {
    if (!original) {
      blocosRef.current.forEach((b) => b?.antesDeAlternar());
      setTextosGeral(lerEditsGeral().textos);
      void guardarGeral();
    }
    setModo(original ? "editado" : "original");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [original, apagadasGeral, geralCarregado]);

  async function handleExport(tipo: "pdf" | "pptx") {
    const deck = deckRef.current;
    if (!deck || !sigla || !todosCarregados) return;
    (document.activeElement as HTMLElement | null)?.blur();
    setExportando(tipo);
    const abertosAntes = abertos;
    try {
      // O export desenha as páginas a partir do ecrã: abre todas as secções e espera pelo render.
      if (abertos.size < blocos.length) {
        setAbertos(new Set(blocos.map((_, i) => i)));
        await new Promise((r) => setTimeout(r, 600));
      }
      // Exportar grava primeiro tudo: capa/fim e cada bloco no seu scope.
      const oks = await Promise.all([guardarGeral(), ...blocosRef.current.map((b) => b?.guardar() ?? Promise.resolve(true))]);
      if (oks.some((ok) => !ok)) return;
      const nome = nomeFicheiroCombinado(sigla, turmasInfoTodas, tipo);
      if (tipo === "pdf") await exportDeckPdf(deck, nome);
      else
        await exportDeckPptx(
          deck,
          (pageId) => {
            const s = separarPrefixo(pageId);
            return s ? blocosRef.current[s.bloco]?.chartExport(s.pageId) : undefined;
          },
          nome,
        );
    } catch (e) {
      console.error(e);
      setErro(`Erro ao gerar o ${tipo.toUpperCase()}.`);
    } finally {
      setAbertos(abertosAntes);
      setExportando(null);
    }
  }

  if (!sigla || blocos.length === 0) return <p className="text-sm text-red-500">Falta sigla/programas na URL.</p>;

  const programasTxt = blocos.map((b) => b.programa).join(" + ");
  const textosVistos = original ? {} : textosGeral;
  const apagadasVistas = original ? new Set<string>() : apagadasGeral;
  const geralPronto = geralCarregado && todosCarregados;

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-gray-200 mb-6">
        <div className="max-w-[1140px] mx-auto px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <h1 className="text-lg font-bold truncate" style={{ color: BRAND.teal }}>
              {sigla} — relatório combinado: {programasTxt}
            </h1>
            <p className="text-xs text-gray-500">
              {blocos.length} programas · {nTurmas} turmas · {respostas} respostas
              {erro && <span className="block text-red-500">{erro}</span>}
            </p>
          </div>
          <div className="flex gap-2 items-center flex-wrap">
            <span className="text-xs text-gray-400">
              {original ? "A ver o original (sem edições)" : aGuardar ? "A guardar…" : "As alterações são guardadas automaticamente"}
            </span>
            <button onClick={alternarOriginal} className="px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition">
              {original ? "Voltar às edições" : "Ver original"}
            </button>
            <button
              onClick={() => setAbertos(abertos.size === blocos.length ? new Set() : new Set(blocos.map((_, i) => i)))}
              className="px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition"
            >
              {abertos.size === blocos.length ? "Fechar todos" : "Abrir todos"}
            </button>
            {!original && apagadasGeral.size > 0 && (
              <button onClick={() => setApagadasGeral(new Set())} className="text-xs text-gray-500 hover:text-gray-700 underline">
                Repor capa/fim
              </button>
            )}
            <button
              onClick={() => handleExport("pdf")}
              disabled={exportando !== null || !geralPronto}
              className="px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition disabled:opacity-50"
            >
              {exportando === "pdf" ? "A gerar PDF…" : "Gerar PDF"}
            </button>
            <button
              onClick={() => handleExport("pptx")}
              disabled={exportando !== null || !geralPronto}
              className="px-3 py-1.5 rounded-lg text-white text-sm font-medium transition hover:opacity-90 disabled:opacity-50"
              style={{ background: BRAND.teal }}
            >
              {exportando === "pptx" ? "A gerar PPTX…" : "Gerar PPTX"}
            </button>
          </div>
        </div>
      </header>

      <div ref={deckRef} className="rs-deck relative flex flex-col items-center gap-6 pb-16">
        <DeckEditContext.Provider value={{ textos: textosVistos, editavel: !original, idioma: idiomaGeral }}>
          {geralPronto && !apagadasVistas.has("hero") && (
            <PageRow key={`hero-${modo}`} toolbar={<Btn tone="danger" onClick={() => setConfirmarApagar("hero")}>Apagar</Btn>}>
              <HeroPage pageId="hero" subtitulo={scopeTemporal(turmasInfoTodas, idiomaGeral)} detalhe={`${sigla} — ${blocos.map((b) => b.programa).join(" · ")}`} />
            </PageRow>
          )}
        </DeckEditContext.Provider>

        {blocos.map((b, i) => (
          <ProgramaDeck
            key={`${i}:${b.programa}`}
            ref={(h) => {
              blocosRef.current[i] = h;
            }}
            sigla={sigla}
            programa={b.programa}
            turmas={b.turmas}
            bloco={{ prefixo: prefixoBloco(i), modo, onEstado: onEstados[i], aberto: abertos.has(i), onAlternar: () => alternarBloco(i) }}
          />
        ))}

        <DeckEditContext.Provider value={{ textos: textosVistos, editavel: !original, idioma: idiomaGeral }}>
          {geralPronto && !apagadasVistas.has("end") && (
            <PageRow key={`end-${modo}`} toolbar={<Btn tone="danger" onClick={() => setConfirmarApagar("end")}>Apagar</Btn>}>
              <EndPage pageId="end" />
            </PageRow>
          )}
        </DeckEditContext.Provider>
      </div>

      <Modal
        open={confirmarApagar !== null}
        onClose={() => setConfirmarApagar(null)}
        title="Apagar página"
        size="sm"
        footer={
          <>
            <button onClick={() => setConfirmarApagar(null)} className="px-3 py-1.5 text-sm text-gray-600">Cancelar</button>
            <button
              onClick={() => {
                if (confirmarApagar) setApagadasGeral((s) => new Set(s).add(confirmarApagar));
                setConfirmarApagar(null);
              }}
              className="px-3 py-1.5 rounded-lg text-sm text-white bg-red-600 hover:bg-red-700"
            >
              Apagar
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-600">A página sai do relatório e do export. Pode ser reposta no topo.</p>
      </Modal>
    </>
  );
}

export default function RelatorioCombinadoPage() {
  return (
    <main className="min-h-screen bg-neutral-700">
      <Suspense fallback={<p className="text-sm text-gray-300 text-center pt-8">A carregar…</p>}>
        <CombinadoConteudo />
      </Suspense>
    </main>
  );
}
