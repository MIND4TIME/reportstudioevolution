"use client";

// Deck de UM programa — o relatório de sigla+programa+turmas, com a mesma ordem, conteúdo e
// edição em ecrã do report.html do m4t-op (output-inventory §1.2 e §6):
//   tabelas individuais → capa → banner → por secção: capa, Global (>1 turma), 1 gráfico por
//   turma, perguntas abertas paginadas → end page.
// Edição: texto (contentEditable), apagar página, Resumo, cor por barra, rótulos, perguntas
// do gráfico, orientação (evaluation) e largura das barras.
// Edições gravadas em report_edits (ADR 0002): abre na versão mais recente; cada alteração é
// guardada automaticamente (versão nova, só se mudou algo); "Ver original" mostra o relatório só
// a partir dos dados (só leitura).
//
// Dois usos (ADR 0003):
//  • sozinho (/relatorio): a página inteira — cabeçalho, deck, export.
//  • como bloco do relatório combinado (/relatorio/combinado, prop `bloco`): sem capa geral nem
//    página final (são do combinado), sem cabeçalho fixo (uma barra fina por cima do bloco), ids
//    das páginas no DOM com prefixo (únicos entre blocos). As edições continuam no scope do
//    programa — o mesmo scopeKey do relatório individual.

import { useCallback, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import Modal from "@/components/Modal";
import { BRAND, REPORT_PICKER } from "@/lib/brand";
import type { DeckBar } from "@/components/report/DeckChart";
import {
  HeroPage,
  BannerPage,
  CapaSecaoPage,
  EndPage,
  ChartPage,
  ParticipantTablePage,
  TextPage,
  SummaryPage,
  usePaginacao,
  useTextosDeck,
  DeckEditContext,
} from "@/components/report/DeckPages";
import type { Participante, QuestionAverage } from "@/lib/report";
import { SECAO_HEADER, TEXTOS_DECK, scopeTemporal, trainers, nomeFicheiro, corBarra, type Secao } from "@/lib/report-deck";
import type { Idioma } from "@/lib/equivalencias";
import { exportDeckPdf, exportDeckPptx, type ChartExport } from "@/lib/export";
import { EDITS_VAZIAS, assinaturaEdits, recolherTextos, type ChartCfg, type ReportEdits, type TextoEditado } from "@/lib/report-edits";
import { formatDateTimeLisbon } from "@/lib/dates";
import { paraNomeCompleto, type Formador } from "@/lib/formadores";

// ── dados da API ───────────────────────────────────────────────────────────────────────
interface SecaoData {
  global: { averages: QuestionAverage[]; responseCount: number };
  porTurma: { turma: string; averages: QuestionAverage[]; responseCount: number }[];
  perguntasAbertas: { question: string; answers: string[] }[];
  perguntasAbertasOcultas: { question: string; answers: string[] }[]; // fora da curadoria (podem entrar como exceção)
}

interface TurmaInfo {
  turma: string;
  formador: string | null;
  sessaoInicio: string | null;
  sessaoFim: string | null;
  fonte: "override" | "contrato" | "pendente";
}

export interface ReportData {
  sigla: string;
  programa: string;
  turmas: string[];
  turmasInfo: TurmaInfo[];
  /** Definições → Formadores: sigla (vista na app) → nome completo (vai para o cliente). */
  formadores: Formador[];
  responseCountGlobal: number;
  assessment: SecaoData;
  evaluation: SecaoData;
  participantesPorTurma: { turma: string; participantes: Participante[]; mediaTurma: number | null }[];
  /** Perguntas deste relatório por secção e formulário (botão "Perguntas"). */
  formularios: { sec: Secao; form: string; perguntas: { question: string; numerica: boolean }[] }[];
  curadoria: {
    titulo: string | null;
    subtitulo: string | null;
    locked: boolean;
    skipAssessmentCharts: boolean;
    rotulos: Record<string, string>; // question → rótulo curto curado (idioma automático)
    /** Texto completo das perguntas juntadas ("≡chave" → texto), idioma automático. */
    titulos: Record<string, string>;
    /** Rótulos/textos quando o relatório tem idioma escolhido (ADR 0004). */
    porIdioma: Record<Idioma, { rotulos: Record<string, string>; titulos: Record<string, string> }>;
    subtituloEn: string | null;
    /** Idioma por defeito do programa (Definições); null = automático. */
    idioma: Idioma | null;
  };
}

// ── páginas do deck ────────────────────────────────────────────────────────────────────
type PageSpec =
  | { id: string; kind: "participantes"; turma: string; participantes: Participante[] }
  | { id: string; kind: "hero" }
  | { id: string; kind: "banner" }
  | { id: string; kind: "capa"; sec: Secao }
  | { id: string; kind: "chart"; sec: Secao; titulo: string; averages: QuestionAverage[]; responseCount: number }
  | { id: string; kind: "texto"; sec: Secao; question: string; answers: string[] }
  | { id: string; kind: "end" };

/** extras = perguntas abertas fora das Definições mostradas neste relatório; retiradas = as que
 * as Definições mostram mas este relatório tira ("secção|pergunta"). */
function buildPages(d: ReportData, extras: ReadonlySet<string>, retiradas: ReadonlySet<string>, bloco: boolean): PageSpec[] {
  const pages: PageSpec[] = [];
  for (const g of d.participantesPorTurma) {
    if (g.participantes.some((p) => p.respostas.length > 0)) {
      pages.push({ id: `part:${g.turma}`, kind: "participantes", turma: g.turma, participantes: g.participantes.filter((p) => p.respostas.length > 0) });
    }
  }
  // Como bloco do combinado, a capa e a página final são as gerais (uma só para todo o deck).
  if (!bloco) pages.push({ id: "hero", kind: "hero" });
  pages.push({ id: "banner", kind: "banner" });
  for (const sec of ["assessment", "evaluation"] as const) {
    const s = d[sec];
    pages.push({ id: `capa:${sec}`, kind: "capa", sec });
    // skip_assessment_charts (curadoria): o programa não leva gráficos de assessment, como no antigo.
    const semGraficos = sec === "assessment" && d.curadoria.skipAssessmentCharts;
    const turmasComDados = semGraficos ? [] : s.porTurma.filter((t) => t.averages.length > 0);
    if (turmasComDados.length > 1) {
      pages.push({ id: `chart:${sec}:global`, kind: "chart", sec, titulo: "Global", averages: s.global.averages, responseCount: s.global.responseCount });
    }
    for (const t of turmasComDados) {
      pages.push({ id: `chart:${sec}:${t.turma}`, kind: "chart", sec, titulo: t.turma, averages: t.averages, responseCount: t.responseCount });
    }
    for (const p of s.perguntasAbertas) {
      if (retiradas.has(`${sec}|${p.question}`)) continue;
      pages.push({ id: `texto:${sec}:${p.question}`, kind: "texto", sec, question: p.question, answers: p.answers });
    }
    for (const p of s.perguntasAbertasOcultas) {
      if (extras.has(`${sec}|${p.question}`)) pages.push({ id: `texto:${sec}:${p.question}`, kind: "texto", sec, question: p.question, answers: p.answers });
    }
  }
  if (!bloco) pages.push({ id: "end", kind: "end" });
  return pages;
}

/** Páginas que só existem no relatório individual: no bloco não aparecem, mas os textos editados
 * nelas no individual não se podem perder quando o bloco grava no mesmo scope. */
const SO_NO_INDIVIDUAL = (key: string) => key.startsWith("hero:") || key.startsWith("end:");

// ── estado de edição dos gráficos ──────────────────────────────────────────────────────
const EDITS_VAZIAS_SET: ReadonlySet<string> = new Set();

/** Por defeito ficam de fora as perguntas escondidas nas Definições (voltam em "Selecionar perguntas"). */
function cfgDefault(sec: Secao, averages: QuestionAverage[] = []): ChartCfg {
  const excluidas = averages.filter((a) => a.oculta).map((a) => a.question);
  return sec === "evaluation"
    ? { orientacao: "horizontal", barWidth: 35, excluidas, cores: {} }
    : { orientacao: "vertical", barWidth: 30, excluidas, cores: {} };
}

type Painel =
  | { tipo: "apagar"; pageId: string }
  | { tipo: "cor"; pageId: string; question: string }
  | { tipo: "rotulos"; pageId: string }
  | { tipo: "extras" }
  | { tipo: "perguntas"; pageId: string }
  | { tipo: "largura"; pageId: string };

// ── UI auxiliar ────────────────────────────────────────────────────────────────────────
export function Btn({ children, onClick, tone = "default" }: { children: ReactNode; onClick: () => void; tone?: "default" | "danger" | "primary" }) {
  const cls =
    tone === "danger"
      ? "bg-red-50 text-red-600 border-red-200 hover:bg-red-100"
      : tone === "primary"
        ? "text-white border-transparent hover:opacity-90"
        : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50";
  return (
    <button
      onClick={onClick}
      className={`w-full text-left px-2.5 py-1.5 rounded-md border text-xs font-medium transition ${cls}`}
      style={tone === "primary" ? { background: BRAND.teal } : undefined}
    >
      {children}
    </button>
  );
}

export function PageRow({ children, toolbar }: { children: ReactNode; toolbar: ReactNode }) {
  const { editavel } = useContext(DeckEditContext); // "Ver original" = só leitura, sem botões
  return (
    <div className="flex items-start gap-3">
      <div className="shadow-md">{children}</div>
      <div className="w-36 flex flex-col gap-1.5 sticky top-4">{editavel && toolbar}</div>
    </div>
  );
}

/** Pergunta aberta: pagina por altura real e põe cada página na sua linha (com Resumo antes). */
function TextoRows(props: {
  spec: Extract<PageSpec, { kind: "texto" }>;
  /** Texto a mostrar como título (a pergunta, ou o texto da métrica se foi juntada). */
  titulo: string;
  apagadas: ReadonlySet<string>;
  temResumo: boolean;
  onApagar: (pageId: string) => void;
  onResumo: () => void;
}) {
  const { spec } = props;
  const { chunks, medidor } = usePaginacao(props.titulo, spec.answers);
  const header = useTextosDeck().secao[spec.sec];
  const resumoId = `${spec.id}#resumo`;
  return (
    <>
      {medidor}
      {props.temResumo && !props.apagadas.has(resumoId) && (
        <PageRow toolbar={<Btn tone="danger" onClick={() => props.onApagar(resumoId)}>Apagar</Btn>}>
          <SummaryPage pageId={resumoId} header={header} question={props.titulo} />
        </PageRow>
      )}
      {(chunks ?? []).map((answers, i) => {
        const pageId = `${spec.id}#${i}`;
        if (props.apagadas.has(pageId)) return null;
        return (
          <PageRow
            key={pageId}
            toolbar={
              <>
                <Btn tone="danger" onClick={() => props.onApagar(pageId)}>Apagar</Btn>
                {i === 0 && (
                  <Btn tone={props.temResumo ? "danger" : "primary"} onClick={props.onResumo}>
                    {props.temResumo ? "Eliminar Resumo" : "Criar Resumo"}
                  </Btn>
                )}
              </>
            }
          >
            <TextPage pageId={pageId} header={header} titulo={i === 0 ? props.titulo : null} answers={answers} />
          </PageRow>
        );
      })}
    </>
  );
}

// ── componente ─────────────────────────────────────────────────────────────────────────
/** O que o relatório combinado pede a cada bloco. */
export interface ProgramaDeckHandle {
  /** Grava já o que houver por gravar (antes do export). false = falhou. */
  guardar(): Promise<boolean>;
  /** Dados do gráfico para o PPTX — pageId SEM o prefixo do bloco. */
  chartExport(pageId: string): ChartExport | undefined;
  /** Antes de o combinado alternar "Ver original": guarda o rascunho dos textos e grava. */
  antesDeAlternar(): void;
}

/** Estado de um bloco que o combinado mostra no cabeçalho e usa na capa geral. */
export interface ProgramaDeckEstado {
  data: ReportData | null;
  /** Idioma dos textos fixos deste bloco (o combinado usa-o na capa geral). */
  idioma: Idioma;
  aGuardar: boolean;
  erro: string | null;
}

export interface ProgramaDeckBloco {
  /** Prefixo dos data-page-id no DOM (únicos entre blocos). As chaves das edições não mudam. */
  prefixo: string;
  modo: "editado" | "original";
  onEstado?: (e: ProgramaDeckEstado) => void;
  /** Secção colapsável: fechado = só a barra do programa. As páginas continuam montadas (com
   * layout, para a paginação medir bem); o combinado abre tudo antes de exportar. */
  aberto: boolean;
  onAlternar: () => void;
}

export default function ProgramaDeck(props: {
  sigla: string | null;
  programa: string | null;
  turmas: string[];
  /** Presente = bloco do relatório combinado; ausente = relatório individual (página inteira). */
  bloco?: ProgramaDeckBloco;
  ref?: Ref<ProgramaDeckHandle>;
}) {
  const { sigla, programa, turmas, bloco, ref } = props;

  const [data, setData] = useState<ReportData | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [exportando, setExportando] = useState<"pdf" | "pptx" | null>(null);
  const [apagadas, setApagadas] = useState<Set<string>>(new Set());
  const [resumos, setResumos] = useState<Set<string>>(new Set());
  const [extras, setExtras] = useState<Set<string>>(new Set()); // perguntas abertas mostradas por exceção
  const [retiradas, setRetiradas] = useState<Set<string>>(new Set()); // perguntas abertas tiradas deste relatório
  const [charts, setCharts] = useState<Record<string, ChartCfg>>({});
  const [rotulos, setRotulos] = useState<Record<Secao, Record<string, string>>>({ assessment: {}, evaluation: {} });
  // Idioma escolhido neste relatório (gravado com as edições); null = o do programa, senão automático.
  const [idiomaRel, setIdiomaRel] = useState<Idioma | null>(null);
  const [painel, setPainel] = useState<Painel | null>(null);
  // Textos editados que o deck usa ao montar (versão carregada, ou rascunho ao voltar do original).
  const [textosBase, setTextosBase] = useState<Record<string, TextoEditado>>({});
  const [modoProprio, setModo] = useState<"editado" | "original">("editado");
  const modo = bloco?.modo ?? modoProprio; // no combinado quem manda é o cabeçalho geral
  const [versao, setVersao] = useState<{ createdAt: string; versoes: number } | null>(null);
  const [aGuardar, setAGuardar] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  // Assinatura da última versão gravada (ou do "sem edições") — evita versões repetidas.
  const ultimaAssinatura = useRef(assinaturaEdits(EDITS_VAZIAS));
  const deckRef = useRef<HTMLDivElement>(null);
  // Gravação automática: temporizador do próximo save, save em curso e pedido entretanto.
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aGuardarRef = useRef(false);
  const guardarDeNovo = useRef(false);
  const ultimoFormador = useRef<string | null>(null);
  // Último deck montado: ao sair por um link da app o deck já saiu do ecrã, mas o texto ainda se lê.
  const ultimoDeck = useRef<HTMLDivElement | null>(null);
  // Bloco: textos das páginas que o bloco não mostra (capa/fim do individual) — regravados tal e qual.
  const textosSoIndividual = useRef<Record<string, TextoEditado>>({});
  const original = modo === "original";
  const emBloco = !!bloco;

  useEffect(() => {
    if (!sigla || !programa) return;
    const qs = new URLSearchParams({ sigla, programa });
    turmas.forEach((t) => qs.append("turma", t));
    Promise.all([fetch(`/api/report/data?${qs}`).then((r) => r.json()), fetch(`/api/report/edits?${qs}`).then((r) => r.json())])
      .then(([d, ed]) => {
        if (d.error) return setErro(d.error);
        if (ed?.error) return setErro(ed.error);
        if (ed) {
          const e = ed.edits as ReportEdits;
          setApagadas(new Set(e.apagadas));
          setResumos(new Set(e.resumos));
          setExtras(new Set(e.extras ?? []));
          setRetiradas(new Set(e.retiradas ?? []));
          setCharts(e.charts);
          setRotulos(e.rotulos);
          setIdiomaRel(e.idioma ?? null);
          setTextosBase(e.textos);
          textosSoIndividual.current = Object.fromEntries(Object.entries(e.textos).filter(([k]) => SO_NO_INDIVIDUAL(k)));
          setVersao({ createdAt: ed.createdAt, versoes: ed.versoes });
          ultimaAssinatura.current = assinaturaEdits(e);
          const tr = e.textos["banner:trainers"];
          ultimoFormador.current = typeof tr === "string" ? tr.trim() : null;
        }
        setData(d);
      })
      .catch(() => setErro("Erro ao carregar o relatório."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sigla, programa, turmas.join(",")]);

  const pages = useMemo(
    () => (data ? buildPages(data, original ? EDITS_VAZIAS_SET : extras, original ? EDITS_VAZIAS_SET : retiradas, emBloco) : []),
    [data, extras, retiradas, original, emBloco],
  );
  // Idioma: o do relatório, senão o do programa; null = automático (textos fixos em PT, perguntas
  // juntadas no idioma da maioria das respostas). Vale também no "Ver original" (é apresentação).
  const idiomaEsc: Idioma | null = idiomaRel ?? data?.curadoria.idioma ?? null;
  const lang: Idioma = idiomaEsc ?? "pt";
  const cur = useMemo(
    () => (!data ? { rotulos: {}, titulos: {} } : idiomaEsc ? data.curadoria.porIdioma[idiomaEsc] : { rotulos: data.curadoria.rotulos, titulos: data.curadoria.titulos }),
    [data, idiomaEsc],
  ) as { rotulos: Record<string, string>; titulos: Record<string, string> };
  const tituloDe = useCallback((q: string) => cur.titulos[q] ?? q, [cur]);

  const chartSpecs = useMemo(() => {
    const m = new Map<string, Extract<PageSpec, { kind: "chart" }>>();
    for (const p of pages) if (p.kind === "chart") m.set(p.id, p);
    return m;
  }, [pages]);

  // "Ver original" = relatório só a partir dos dados: ignora todas as edições.
  const apagadasV = original ? EDITS_VAZIAS_SET : apagadas;
  const resumosV = original ? EDITS_VAZIAS_SET : resumos;
  const rotulosV = original ? EDITS_VAZIAS.rotulos : rotulos;
  const chartsV = original ? EDITS_VAZIAS.charts : charts;

  const cfgOf = useCallback(
    (pageId: string): ChartCfg => {
      const spec = chartSpecs.get(pageId);
      return chartsV[pageId] ?? cfgDefault(spec?.sec ?? "assessment", spec?.averages);
    },
    [chartsV, chartSpecs],
  );
  const setCfg = (pageId: string, patch: Partial<ChartCfg>) => setCharts((c) => ({ ...c, [pageId]: { ...cfgOf(pageId), ...patch } }));

  const barsOf = useCallback(
    (pageId: string): DeckBar[] => {
      const spec = chartSpecs.get(pageId);
      if (!spec) return [];
      const cfg = cfgOf(pageId);
      return spec.averages
        .filter((a) => !cfg.excluidas.includes(a.question))
        .map((a) => ({
          question: a.question,
          titulo: tituloDe(a.question),
          label: rotulosV[spec.sec][a.question] ?? cur.rotulos[a.question] ?? tituloDe(a.question),
          media: a.media,
          cor: cfg.cores[a.question] ?? corBarra(a.media, spec.sec, cfg.orientacao),
        }));
    },
    [chartSpecs, cfgOf, rotulosV, cur, tituloDe],
  );

  const chartExport = useCallback(
    (pageId: string): ChartExport | undefined => {
      const spec = chartSpecs.get(pageId);
      if (!spec) return undefined;
      return { titulo: spec.titulo, orientacao: cfgOf(pageId).orientacao, bars: barsOf(pageId), responseCount: spec.responseCount };
    },
    [chartSpecs, cfgOf, barsOf],
  );

  const apagar = (pageId: string) => setApagadas((s) => new Set(s).add(pageId));

  /** Grava uma versão nova em report_edits se houver alterações desde a última (devolve false se
   * falhar). Textos lidos do DOM, só o que difere do gerado. Chamado automaticamente a cada
   * alteração (auto) e antes de cada export — o que se entrega fica sempre gravado (ADR 0002:
   * não se guardam ficheiros, reexporta-se da última edição). Os edits são lidos de forma
   * síncrona, antes de qualquer await — "Ver original" pode chamar e trocar logo a seguir. */
  /** Estado atual das edições (textos lidos do deck). */
  function lerEdits(deck: HTMLElement): ReportEdits {
    return {
      textos: bloco ? { ...textosSoIndividual.current, ...recolherTextos(deck) } : recolherTextos(deck),
      apagadas: [...apagadas],
      resumos: [...resumos],
      charts,
      rotulos,
      extras: [...extras],
      retiradas: [...retiradas],
      idioma: idiomaRel,
    };
  }
  /** Há alterações por gravar? (para o aviso do browser ao sair) */
  function porGravar(): boolean {
    const deck = deckRef.current ?? ultimoDeck.current;
    if (!deck || original) return false;
    return aGuardarRef.current || assinaturaEdits(lerEdits(deck)) !== ultimaAssinatura.current;
  }
  const porGravarRef = useRef(porGravar);
  useEffect(() => {
    porGravarRef.current = porGravar;
  });

  async function guardar(opts: { auto?: boolean; keepalive?: boolean } = {}): Promise<boolean> {
    const { auto = false, keepalive = false } = opts;
    const deck = deckRef.current ?? ultimoDeck.current;
    if (!deck || original || !sigla || !programa) return true;
    if (autoTimer.current) {
      clearTimeout(autoTimer.current);
      autoTimer.current = null;
    }
    if (aGuardarRef.current && !keepalive) {
      guardarDeNovo.current = true; // volta a correr quando o save em curso acabar
      return true;
    }
    // Não tirar o cursor a quem está a escrever; no export sim, para fechar o campo.
    if (!auto) (document.activeElement as HTMLElement | null)?.blur();
    const aEscrever = deck.contains(document.activeElement);
    const edits = lerEdits(deck);
    const assinatura = assinaturaEdits(edits);
    // Formador do banner → turmas: só com o campo fechado (não gravar "Du" a meio de "Dulce").
    const formador = edits.textos["banner:trainers"];
    const formadorNovo = !aEscrever && typeof formador === "string" && formador.trim() !== ultimoFormador.current;
    if (assinatura === ultimaAssinatura.current && !formadorNovo) return true;
    aGuardarRef.current = true;
    setAGuardar(true);
    try {
      if (assinatura !== ultimaAssinatura.current) {
        const r = await fetch("/api/report/edits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sigla, programa, turmas, edits }),
          keepalive, // ao sair da página o pedido tem de sobreviver ao fecho
        }).then((res) => res.json());
        if (r.error) throw new Error(r.error);
        ultimaAssinatura.current = assinatura;
        setVersao((v) => ({ createdAt: r.createdAt, versoes: (v?.versoes ?? 0) + 1 }));
      }
      if (formadorNovo) {
        ultimoFormador.current = (formador as string).trim();
        const msg = await gravarFormador(formador);
        if (msg) setAviso(msg);
      }
      if (auto) setAviso((a) => (a?.startsWith("Não foi possível guardar") ? null : a));
      return true;
    } catch (e) {
      console.error(e);
      if (auto) setAviso("Não foi possível guardar as últimas alterações — a tentar de novo na próxima alteração.");
      else setErro("Erro ao guardar as edições.");
      return false;
    } finally {
      aGuardarRef.current = false;
      setAGuardar(false);
      if (guardarDeNovo.current) {
        guardarDeNovo.current = false;
        agendarGuardar(0);
      }
    }
  }

  /** "Trainers" escrito no banner → formador das turmas (rse_turma_overrides), para valer também
   * fora deste relatório. Turmas sem formador recebem-no; com uma só turma, corrige-a; com várias
   * turmas já com formador não mexe (seriam formadores diferentes) — corrige-se no /curadoria. */
  async function gravarFormador(valor: TextoEditado | undefined): Promise<string | null> {
    if (!data || typeof valor !== "string") return null;
    const formador = valor.trim();
    if (!formador || ["por confirmar", "to be confirmed"].includes(formador.toLowerCase())) return null;
    const semFormador = data.turmasInfo.filter((t) => !t.formador).map((t) => t.turma);
    const alvo = semFormador.length > 0 ? semFormador : data.turmas.length === 1 ? data.turmas : [];
    if (alvo.length === 0) return "Formador editado só neste relatório — com várias turmas, corrige cada uma no /curadoria.";
    const r = await fetch("/api/report/formador", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sigla: data.sigla, programa: data.programa, turmas: alvo, formador }),
    }).then((res) => res.json());
    if (r.error) return `Erro ao gravar o formador: ${r.error}`;
    const gravado: string = r.formador ?? formador; // sigla, quando o nome está nas Definições
    setData((d) => d && { ...d, turmasInfo: d.turmasInfo.map((t) => (alvo.includes(t.turma) ? { ...t, formador: gravado, fonte: "override" as const } : t)) });
    return `Formador "${gravado}" gravado em ${alvo.length} turma${alvo.length > 1 ? "s" : ""}: ${alvo.join(", ")}.`;
  }

  /** Agenda uma gravação automática (adia enquanto houver alterações seguidas). */
  function agendarGuardar(ms: number) {
    if (autoTimer.current) clearTimeout(autoTimer.current);
    autoTimer.current = setTimeout(() => {
      autoTimer.current = null;
      void guardarRef.current({ auto: true });
    }, ms);
  }
  // Os listeners e temporizadores chamam sempre a versão mais recente (com o estado atual).
  const guardarRef = useRef(guardar);
  useEffect(() => {
    guardarRef.current = guardar;
  });

  // Alterações de estado (apagar página, Resumo, cores, rótulos, perguntas) → guardar já.
  useEffect(() => {
    if (!data || original) return;
    agendarGuardar(800);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apagadas, resumos, charts, rotulos, extras, retiradas, idiomaRel]);

  // Texto escrito no deck → guardar após 2 s sem escrever, ou logo ao sair do campo.
  useEffect(() => {
    const deck = deckRef.current;
    if (!data || original || !deck) return;
    ultimoDeck.current = deck;
    const aoEscrever = () => agendarGuardar(2000);
    const aoSair = () => agendarGuardar(300);
    deck.addEventListener("input", aoEscrever);
    deck.addEventListener("focusout", aoSair);
    return () => {
      deck.removeEventListener("input", aoEscrever);
      deck.removeEventListener("focusout", aoSair);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, modo]);

  // Sair da página/separador: gravar o que falta (keepalive) e, se ainda houver algo por gravar,
  // pedir confirmação ao browser.
  useEffect(() => {
    const aoEsconder = () => {
      if (document.visibilityState === "hidden") void guardarRef.current({ auto: true, keepalive: true });
    };
    const antesDeSair = (e: BeforeUnloadEvent) => {
      if (porGravarRef.current()) {
        void guardarRef.current({ auto: true, keepalive: true });
        e.preventDefault();
      }
    };
    document.addEventListener("visibilitychange", aoEsconder);
    window.addEventListener("beforeunload", antesDeSair);
    return () => {
      document.removeEventListener("visibilitychange", aoEsconder);
      window.removeEventListener("beforeunload", antesDeSair);
      // Sair por um link da app (Relatórios, Definições, Início): não há beforeunload — gravar já.
      if (autoTimer.current) void guardarRef.current({ auto: true, keepalive: true });
    };
  }, []);

  /** Alterna para o original e volta sem perder o que não foi guardado (rascunho dos textos). */
  function antesDeAlternar() {
    if (!original && deckRef.current) {
      setTextosBase(recolherTextos(deckRef.current));
      void guardar({ auto: true }); // lê o deck já, antes de trocar
    }
  }
  /** Mudar o idioma remonta o deck (textos fixos novos) sem perder o que se escreveu. */
  function escolherIdioma(i: Idioma | null) {
    antesDeAlternar();
    setIdiomaRel(i);
  }
  function alternarOriginal() {
    antesDeAlternar();
    setModo(original ? "editado" : "original");
  }

  // Combinado: o cabeçalho geral grava/exporta/alterna todos os blocos por aqui.
  const chartExportRef = useRef(chartExport);
  const antesDeAlternarRef = useRef(antesDeAlternar);
  useEffect(() => {
    chartExportRef.current = chartExport;
    antesDeAlternarRef.current = antesDeAlternar;
  });
  useImperativeHandle(ref, () => ({
    guardar: () => guardarRef.current(),
    chartExport: (pageId: string) => chartExportRef.current(pageId),
    antesDeAlternar: () => antesDeAlternarRef.current(),
  }));
  const onEstado = bloco?.onEstado;
  useEffect(() => {
    onEstado?.({ data, idioma: lang, aGuardar, erro });
  }, [onEstado, data, lang, aGuardar, erro]);

  async function handleExport(tipo: "pdf" | "pptx") {
    if (!data || !deckRef.current) return;
    (document.activeElement as HTMLElement | null)?.blur();
    setExportando(tipo);
    try {
      // Exportar grava primeiro (só se houver alterações); no "Ver original" não há o que gravar.
      if (!(await guardar())) return;
      const nome = nomeFicheiro(data.turmasInfo, tipo);
      if (tipo === "pdf") await exportDeckPdf(deckRef.current, nome);
      else await exportDeckPptx(deckRef.current, chartExport, nome);
    } catch (e) {
      console.error(e);
      setErro(`Erro ao gerar o ${tipo.toUpperCase()}.`);
    } finally {
      setExportando(null);
    }
  }

  if (!sigla || !programa) return <p className="text-sm text-red-500">Falta sigla/programa na URL.</p>;
  if (erro) return <p className="text-sm text-red-500">{bloco ? `${programa}: ${erro}` : erro}</p>;
  if (!data) return <p className="text-sm text-gray-400">{bloco ? `${programa}: a carregar…` : "A carregar…"}</p>;

  const scope = scopeTemporal(data.turmasInfo, lang);
  const t = TEXTOS_DECK[lang];
  // Idioma deste relatório (gravado com as edições). Vazio = o do programa nas Definições.
  const seletorIdioma = (pequeno: boolean) =>
    !original && (
      <select
        value={idiomaRel ?? ""}
        onChange={(e) => escolherIdioma((e.target.value || null) as Idioma | null)}
        title="Idioma do relatório: cabeçalhos, rótulos e títulos das perguntas. As respostas ficam como foram escritas."
        className={`${pequeno ? "px-2 py-1 rounded-md text-xs" : "px-2 py-1.5 rounded-lg text-sm"} border border-gray-200 text-gray-600 font-medium bg-white`}
      >
        <option value="">{data.curadoria.idioma ? `Idioma do programa (${data.curadoria.idioma.toUpperCase()})` : "Idioma automático (PT)"}</option>
        <option value="pt">Português</option>
        <option value="en">English</option>
      </select>
    );
  const pendentes = data.turmasInfo.filter((t) => t.fonte === "pendente" || !t.formador);
  // ── Botão "Perguntas": o que aparece neste relatório (sobrepõe-se às Definições só aqui) ──
  const abertaVisivel = (sec: Secao, q: string) =>
    data[sec].perguntasAbertas.some((p) => p.question === q) ? !retiradas.has(`${sec}|${q}`) : extras.has(`${sec}|${q}`);
  const toggleAberta = (sec: Secao, q: string) => {
    const k = `${sec}|${q}`;
    const definida = data[sec].perguntasAbertas.some((p) => p.question === q);
    const alterna = (s: Set<string>) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    };
    if (definida) setRetiradas(alterna);
    else setExtras(alterna);
  };
  const graficosCom = (sec: Secao, q: string) => [...chartSpecs.values()].filter((s) => s.sec === sec && s.averages.some((a) => a.question === q));
  const numericaVisivel = (sec: Secao, q: string) => graficosCom(sec, q).some((s) => !cfgOf(s.id).excluidas.includes(q));
  const toggleNumerica = (sec: Secao, q: string) => {
    const mostrar = !numericaVisivel(sec, q);
    setCharts((c) => {
      const n = { ...c };
      for (const s of graficosCom(sec, q)) {
        const cfg = n[s.id] ?? cfgOf(s.id);
        const excl = cfg.excluidas.filter((x) => x !== q);
        n[s.id] = { ...cfg, excluidas: mostrar ? excl : [...excl, q] };
      }
      return n;
    });
  };
  const temGraficos = (sec: Secao, q: string) => graficosCom(sec, q).length > 0;

  function renderPage(p: PageSpec): ReactNode {
    if (p.kind !== "texto" && apagadasV.has(p.id)) return null;
    const apagarBtn = (
      <Btn tone="danger" onClick={() => setPainel({ tipo: "apagar", pageId: p.id })}>
        Apagar
      </Btn>
    );
    switch (p.kind) {
      case "participantes":
        return (
          <PageRow key={p.id} toolbar={apagarBtn}>
            <ParticipantTablePage pageId={p.id} turma={p.turma} participantes={p.participantes} rotulos={cur.rotulos} titulos={cur.titulos} />
          </PageRow>
        );
      case "hero":
        return (
          <PageRow key={p.id} toolbar={apagarBtn}>
            <HeroPage pageId={p.id} subtitulo={scope} />
          </PageRow>
        );
      case "banner":
        return (
          <PageRow key={p.id} toolbar={apagarBtn}>
            <BannerPage
              pageId={p.id}
              titulo={data!.curadoria.titulo ?? data!.programa}
              subtitulo={(idiomaEsc === "en" ? data!.curadoria.subtituloEn : null) ?? data!.curadoria.subtitulo ?? ""}
              scope={scope}
              trainers={paraNomeCompleto(trainers(data!.turmasInfo, lang), data!.formadores ?? [])}
            />
          </PageRow>
        );
      case "capa":
        return (
          <PageRow key={p.id} toolbar={apagarBtn}>
            <CapaSecaoPage pageId={p.id} sec={p.sec} />
          </PageRow>
        );
      case "chart": {
        const cfg = cfgOf(p.id);
        return (
          <PageRow
            key={p.id}
            toolbar={
              <>
                {apagarBtn}
                <Btn onClick={() => setPainel({ tipo: "rotulos", pageId: p.id })}>Editar rótulos</Btn>
                <Btn onClick={() => setPainel({ tipo: "perguntas", pageId: p.id })}>Selecionar perguntas</Btn>
                {p.sec === "evaluation" && (
                  <Btn onClick={() => setCfg(p.id, { orientacao: cfg.orientacao === "horizontal" ? "vertical" : "horizontal", barWidth: cfg.orientacao === "horizontal" ? 30 : 35 })}>
                    {cfg.orientacao === "horizontal" ? "Barras verticais" : "Barras horizontais"}
                  </Btn>
                )}
                <Btn onClick={() => setPainel({ tipo: "largura", pageId: p.id })}>Largura barras</Btn>
                <p className="text-[10px] text-gray-400 leading-tight px-1">Clicar numa barra muda a cor.</p>
              </>
            }
          >
            <ChartPage
              pageId={p.id}
              header={t.secao[p.sec]}
              titulo={p.titulo}
              bars={barsOf(p.id)}
              orientacao={cfg.orientacao}
              barWidth={cfg.barWidth}
              responseCount={p.responseCount}
              onBarClick={original ? undefined : (question) => setPainel({ tipo: "cor", pageId: p.id, question })}
            />
          </PageRow>
        );
      }
      case "texto":
        return (
          <TextoRows
            key={p.id}
            spec={p}
            titulo={tituloDe(p.question)}
            apagadas={apagadasV}
            temResumo={resumosV.has(p.id)}
            onApagar={(pageId) => setPainel({ tipo: "apagar", pageId })}
            onResumo={() =>
              setResumos((s) => {
                const n = new Set(s);
                if (n.has(p.id)) n.delete(p.id);
                else n.add(p.id);
                return n;
              })
            }
          />
        );
      case "end":
        return (
          <PageRow key={p.id} toolbar={apagarBtn}>
            <EndPage pageId={p.id} />
          </PageRow>
        );
    }
  }

  const painelSpec = painel && "pageId" in painel && painel.tipo !== "apagar" ? chartSpecs.get(painel.pageId) : undefined;

  const estadoGravacao = original
    ? "A ver o original (sem edições)"
    : aGuardar
      ? "A guardar…"
      : versao
        ? `Guardado automaticamente · ${formatDateTimeLisbon(versao.createdAt)}`
        : "As alterações são guardadas automaticamente";

  return (
    <>
      {bloco ? (
        // Barra do bloco no combinado (fora das .page — não vai para o export).
        <div className="w-[960px] mr-[156px] flex items-center justify-between gap-3 flex-wrap rounded-lg bg-white/95 px-3 py-2 text-xs">
          <button type="button" onClick={bloco.onAlternar} aria-expanded={bloco.aberto} className="min-w-0 text-left flex-1 flex items-start gap-2">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`w-4 h-4 mt-0.5 shrink-0 text-gray-500 transition-transform ${bloco.aberto ? "rotate-90" : ""}`}
              aria-hidden
            >
              <path d="M9 6l6 6-6 6" />
            </svg>
            <span className="min-w-0">
            <span className="font-bold text-sm" style={{ color: BRAND.teal }}>
              {data.programa}
            </span>
            <span className="text-gray-500">
              {" "}
              · {data.turmas.join(", ")} · {data.responseCountGlobal} respostas
            </span>
            {pendentes.length > 0 && <span className="text-amber-600"> · formador por confirmar em {pendentes.map((t) => t.turma).join(", ")}</span>}
            {aviso && (
              <span className="block" style={{ color: BRAND.teal }}>
                {aviso}
              </span>
            )}
            </span>
          </button>
          <div className="flex gap-2 items-center">
            <span className="text-gray-400">{estadoGravacao}</span>
            {seletorIdioma(true)}
            {!original && (
              <button onClick={() => setPainel({ tipo: "extras" })} className="px-2.5 py-1 rounded-md border border-gray-200 text-gray-600 font-medium hover:bg-gray-50 transition">
                Perguntas
              </button>
            )}
            {!original && apagadas.size > 0 && (
              <button onClick={() => setApagadas(new Set())} className="text-gray-500 hover:text-gray-700 underline">
                Repor {apagadas.size} página{apagadas.size > 1 ? "s" : ""}
              </button>
            )}
          </div>
        </div>
      ) : (
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-gray-200 mb-6">
        <div className="max-w-[1140px] mx-auto px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
          <div className="min-w-0 flex items-start gap-3">
            <div className="min-w-0">
            <h1 className="text-lg font-bold truncate" style={{ color: BRAND.teal }}>
              {data.sigla} — {data.programa}
            </h1>
            <p className="text-xs text-gray-500">
              {data.turmas.join(", ")} · {data.responseCountGlobal} respostas
              {pendentes.length > 0 && <span className="text-amber-600"> · formador por confirmar em {pendentes.map((t) => t.turma).join(", ")}</span>}
              {aviso && (
                <span className="block" style={{ color: BRAND.teal }}>
                  {aviso}
                </span>
              )}
            </p>
            </div>
          </div>
          <div className="flex gap-2 items-center flex-wrap">
            <span className="text-xs text-gray-400">
              {original
                ? "A ver o original (sem edições)"
                : aGuardar
                  ? "A guardar…"
                  : versao
                    ? `Guardado automaticamente · ${formatDateTimeLisbon(versao.createdAt)}`
                    : "As alterações são guardadas automaticamente"}
            </span>
            {seletorIdioma(false)}
            {!original && (
              <button
                onClick={() => setPainel({ tipo: "extras" })}
                className="px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition"
              >
                Perguntas
              </button>
            )}
            <button onClick={alternarOriginal} className="px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition">
              {original ? "Voltar às edições" : "Ver original"}
            </button>
            {!original && apagadas.size > 0 && (
              <button onClick={() => setApagadas(new Set())} className="text-xs text-gray-500 hover:text-gray-700 underline">
                Repor {apagadas.size} página{apagadas.size > 1 ? "s" : ""} apagada{apagadas.size > 1 ? "s" : ""}
              </button>
            )}
            <button
              onClick={() => handleExport("pdf")}
              disabled={exportando !== null}
              className="px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition disabled:opacity-50"
            >
              {exportando === "pdf" ? "A gerar PDF…" : "Gerar PDF"}
            </button>
            <button
              onClick={() => handleExport("pptx")}
              disabled={exportando !== null}
              className="px-3 py-1.5 rounded-lg text-white text-sm font-medium transition hover:opacity-90 disabled:opacity-50"
              style={{ background: BRAND.teal }}
            >
              {exportando === "pptx" ? "A gerar PPTX…" : "Gerar PPTX"}
            </button>
          </div>
        </div>
      </header>
      )}

      {/* key=modo: remonta o deck ao alternar, para os campos editáveis lerem os valores certos */}
      <DeckEditContext.Provider value={{ textos: original ? {} : textosBase, editavel: !original, prefixo: bloco?.prefixo, idioma: lang }}>
        <div
          key={`${modo}|${lang}`}
          ref={deckRef}
          className={
            bloco
              ? // Fechado: altura 0 em vez de display:none — as páginas mantêm o layout (a paginação
                // das perguntas abertas mede alturas reais) e o estado/edições não se perdem.
                `relative flex flex-col items-center gap-6 ${bloco.aberto ? "" : "h-0 overflow-hidden -mt-6 pointer-events-none"}`
              : "rs-deck relative flex flex-col items-center gap-6 pb-16"
          }
          aria-hidden={bloco && !bloco.aberto ? true : undefined}
          data-bloco={bloco ? programa : undefined}
        >
          {pages.map(renderPage)}
        </div>
      </DeckEditContext.Provider>

      {/* "Perguntas" — o que aparece NESTE relatório, por secção e formulário (gravado com as edições) */}
      <Modal open={painel?.tipo === "extras"} onClose={() => setPainel(null)} title="Perguntas deste relatório" size="lg">
        <div className="space-y-4 max-h-[65vh] overflow-auto">
          <p className="text-xs text-gray-500">
            Marcada = aparece. Começa como nas <a href="/definicoes" className="underline">Definições</a>; o que mudares aqui vale só para este relatório (grava ao
            Guardar/Exportar).
          </p>
          {(["assessment", "evaluation"] as const).map((sec) => {
            const grupos = data.formularios.filter((f) => f.sec === sec);
            if (grupos.length === 0) return null;
            return (
              <div key={sec} className="space-y-2">
                <h3 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>
                  {sec === "assessment" ? "Assessment" : "Avaliação"}
                </h3>
                {grupos.map((g) => (
                  <div key={g.form}>
                    <div className="text-xs font-semibold text-gray-500 mb-1">{g.form}</div>
                    <ul className="space-y-1">
                      {g.perguntas
                        .filter((p) => (p.numerica ? temGraficos(sec, p.question) : true))
                        .filter((p) => p.numerica || data[sec].perguntasAbertas.some((x) => x.question === p.question) || data[sec].perguntasAbertasOcultas.some((x) => x.question === p.question))
                        .map((p) => (
                          <li key={p.question}>
                            <label className="flex items-start gap-2 text-sm text-gray-700">
                              <input
                                type="checkbox"
                                className="mt-1"
                                checked={p.numerica ? numericaVisivel(sec, p.question) : abertaVisivel(sec, p.question)}
                                onChange={() => (p.numerica ? toggleNumerica(sec, p.question) : toggleAberta(sec, p.question))}
                              />
                              <span>
                                {p.numerica ? (rotulos[sec][p.question] ?? cur.rotulos[p.question] ?? tituloDe(p.question)) : tituloDe(p.question)}
                                <span className="text-xs text-gray-400"> · {p.numerica ? "gráfico" : "aberta"}</span>
                              </span>
                            </label>
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </Modal>

      {/* Apagar página */}
      <Modal
        open={painel?.tipo === "apagar"}
        onClose={() => setPainel(null)}
        title="Apagar página"
        size="sm"
        footer={
          <>
            <button onClick={() => setPainel(null)} className="px-3 py-1.5 text-sm text-gray-600">Cancelar</button>
            <button
              onClick={() => {
                if (painel?.tipo === "apagar") apagar(painel.pageId);
                setPainel(null);
              }}
              className="px-3 py-1.5 rounded-lg text-sm text-white bg-red-600 hover:bg-red-700"
            >
              Apagar
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-600">A página sai do relatório e do export. Pode ser reposta no topo enquanto não recarregar.</p>
      </Modal>

      {/* Cor da barra */}
      <Modal open={painel?.tipo === "cor"} onClose={() => setPainel(null)} title="Cor da barra" size="sm">
        {painel?.tipo === "cor" && (
          <div className="space-y-3">
            <p className="text-xs text-gray-500 line-clamp-2">{tituloDe(painel.question)}</p>
            <div className="flex gap-2">
              {REPORT_PICKER.map((c) => (
                <button
                  key={c}
                  aria-label={c}
                  onClick={() => {
                    setCfg(painel.pageId, { cores: { ...cfgOf(painel.pageId).cores, [painel.question]: c } });
                    setPainel(null);
                  }}
                  className="w-10 h-10 rounded-md border border-gray-200"
                  style={{ background: c }}
                />
              ))}
            </div>
            <button
              onClick={() => {
                const cores = { ...cfgOf(painel.pageId).cores };
                delete cores[painel.question];
                setCfg(painel.pageId, { cores });
                setPainel(null);
              }}
              className="text-xs text-gray-500 underline"
            >
              Voltar à cor automática
            </button>
          </div>
        )}
      </Modal>

      {/* Rótulos (valem para a secção inteira, como no antigo) */}
      <Modal
        open={painel?.tipo === "rotulos"}
        onClose={() => setPainel(null)}
        title={painelSpec ? `Rótulos — ${SECAO_HEADER[painelSpec.sec]}` : "Rótulos"}
        size="lg"
        footer={
          painelSpec && (
            <button onClick={() => setRotulos((r) => ({ ...r, [painelSpec.sec]: {} }))} className="px-3 py-1.5 text-sm text-gray-600">
              Repor rótulos
            </button>
          )
        }
      >
        {painelSpec && (
          <div className="space-y-2 max-h-[60vh] overflow-auto">
            <p className="text-xs text-gray-400">Aplica-se a todos os gráficos desta secção. Enter ou sair do campo para aplicar.</p>
            {painelSpec.averages.map((a) => (
              <label key={a.question} className="block">
                <span className="block text-[11px] text-gray-400 truncate" title={tituloDe(a.question)}>{tituloDe(a.question)}</span>
                <input
                  defaultValue={rotulos[painelSpec.sec][a.question] ?? cur.rotulos[a.question] ?? tituloDe(a.question)}
                  onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    setRotulos((r) => {
                      const sec = { ...r[painelSpec.sec] };
                      if (v && v !== a.question) sec[a.question] = v;
                      else delete sec[a.question];
                      return { ...r, [painelSpec.sec]: sec };
                    });
                  }}
                  className="w-full px-2 py-1.5 border border-gray-200 rounded text-sm"
                />
              </label>
            ))}
          </div>
        )}
      </Modal>

      {/* Perguntas no gráfico */}
      <Modal open={painel?.tipo === "perguntas"} onClose={() => setPainel(null)} title="Perguntas no gráfico" size="lg">
        {painel?.tipo === "perguntas" && painelSpec && (
          <div className="space-y-3">
            <div className="flex gap-3 text-xs">
              <button className="underline text-gray-600" onClick={() => setCfg(painel.pageId, { excluidas: [] })}>Selecionar todas</button>
              <button className="underline text-gray-600" onClick={() => setCfg(painel.pageId, { excluidas: painelSpec.averages.map((a) => a.question) })}>Limpar</button>
            </div>
            <div className="space-y-1.5 max-h-[60vh] overflow-auto">
              {painelSpec.averages.map((a) => {
                const excl = cfgOf(painel.pageId).excluidas;
                return (
                  <label key={a.question} className="flex items-start gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={!excl.includes(a.question)}
                      onChange={(e) =>
                        setCfg(painel.pageId, { excluidas: e.target.checked ? excl.filter((q) => q !== a.question) : [...excl, a.question] })
                      }
                    />
                    <span>{rotulos[painelSpec.sec][a.question] ?? cur.rotulos[a.question] ?? tituloDe(a.question)}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </Modal>

      {/* Largura das barras */}
      <Modal
        open={painel?.tipo === "largura"}
        onClose={() => setPainel(null)}
        title="Largura das barras"
        size="sm"
        footer={
          painel?.tipo === "largura" &&
          painelSpec && (
            <button
              onClick={() => {
                const w = cfgOf(painel.pageId).barWidth;
                setCharts((c) => {
                  const n = { ...c };
                  for (const [id, s] of chartSpecs) if (s.sec === painelSpec.sec) n[id] = { ...(n[id] ?? cfgDefault(s.sec, s.averages)), barWidth: w };
                  return n;
                });
              }}
              className="px-3 py-1.5 text-sm text-gray-600"
            >
              Aplicar a toda a secção
            </button>
          )
        }
      >
        {painel?.tipo === "largura" && (
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={10}
              max={80}
              value={cfgOf(painel.pageId).barWidth}
              onChange={(e) => setCfg(painel.pageId, { barWidth: Number(e.target.value) })}
              className="flex-1"
            />
            <span className="text-sm text-gray-600 w-12 text-right">{cfgOf(painel.pageId).barWidth}px</span>
          </div>
        )}
      </Modal>
    </>
  );
}

