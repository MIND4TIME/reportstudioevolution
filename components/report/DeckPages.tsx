"use client";

// Páginas 16:9 do relatório — uma componente por tipo de página do report.html antigo.
// Os textos são editáveis em ecrã (contentEditable, como o antigo); o export lê o DOM, por
// isso o que se edita é o que sai no PDF/PPTX. Cada campo editável tem data-edit-key estável
// e data-edit-default (o gerado) — é assim que as edições se gravam/restauram (ADR 0002).
// Estilos em app/relatorio/deck.css.

/* eslint-disable @next/next/no-img-element -- html2canvas precisa de <img> simples */

import { createContext, useContext, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import DeckChart, { type DeckBar } from "./DeckChart";
import type { Participante } from "@/lib/report";
import type { TextoEditado } from "@/lib/report-edits";
import { SECAO_BG, SECAO_CAPA, TEXTOS_DECK, shortEvalHeader, participantColumns, mediaColuna, type Orientacao } from "@/lib/report-deck";
import type { Idioma } from "@/lib/equivalencias";

const LOGO_BRANCO = "/report/logo-branco.png";
const LOGO_VERDE = "/report/logo-verde.png";
const HOURGLASS = "/report/hourglass-bg.png";
const TEXT_BOX_MAX_HEIGHT = 360;

// ── edição: valores gravados + se o deck está editável ("Ver original" = só leitura) ─────
interface DeckEditState {
  textos: Record<string, TextoEditado>;
  editavel: boolean;
  /** Prefixo do data-page-id no DOM — só no relatório combinado (ids únicos entre blocos).
   * As chaves das edições (data-edit-key) ficam sem prefixo: são as do scope do programa. */
  prefixo?: string;
  /** Idioma dos textos fixos do deck (cabeçalhos, tabela, "NÚMERO DE RESPOSTAS"…). Por omissão PT. */
  idioma?: Idioma;
}
export const DeckEditContext = createContext<DeckEditState>({ textos: {}, editavel: true });

/** Textos fixos do deck no idioma do relatório. */
export function useTextosDeck() {
  return TEXTOS_DECK[useContext(DeckEditContext).idioma ?? "pt"];
}

function useCampo<T extends TextoEditado>(key: string, def: T) {
  const { textos, editavel } = useContext(DeckEditContext);
  const valor = (textos[key] as T | undefined) ?? def;
  const props = {
    contentEditable: editavel,
    suppressContentEditableWarning: true,
    spellCheck: true,
    "data-edit-key": key,
    "data-edit-default": JSON.stringify(def),
  } as const;
  return { valor, props };
}

/** Texto editável numa linha (título, subtítulo, …). */
function Campo({ k, def, as: Tag = "div", className }: { k: string; def: string; as?: "div" | "span" | "h1"; className?: string }) {
  const { valor, props } = useCampo(k, def);
  return (
    <Tag className={className} {...props}>
      {valor}
    </Tag>
  );
}

/** Enter numa lista editável cria um novo ponto (como o antigo). */
function novaLinhaNaLista(e: KeyboardEvent<HTMLUListElement>) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  document.execCommand("insertHTML", false, "<li><br></li>");
}

function ListaEditavel({ k, def }: { k: string; def: string[] }) {
  const { valor, props } = useCampo(k, def);
  const itens = valor.length ? valor : [""];
  return (
    <ul className="answer-list" {...props} onKeyDown={novaLinhaNaLista}>
      {itens.map((a, i) => (
        <li key={i}>{a}</li>
      ))}
    </ul>
  );
}

function PageHeader({ pageId, titulo }: { pageId: string; titulo: string }) {
  return (
    <div className="header">
      <img src={LOGO_BRANCO} alt="" />
      <Campo k={`${pageId}:header`} def={titulo} className="section-title" />
    </div>
  );
}

function Page({ pageId, kind, children, className }: { pageId: string; kind: string; children: ReactNode; className?: string }) {
  const { prefixo } = useContext(DeckEditContext);
  return (
    <div className={`page ${className ?? ""}`} data-page-id={`${prefixo ?? ""}${pageId}`} data-kind={kind}>
      {children}
    </div>
  );
}

/** detalhe: linha extra só na capa geral do relatório combinado (cliente + programas). */
export function HeroPage({ pageId, subtitulo, detalhe }: { pageId: string; subtitulo: string; detalhe?: string }) {
  return (
    <Page pageId={pageId} kind="hero" className="hero">
      <img className="bg" src={HOURGLASS} alt="" />
      <div className="hero">
        <img className="report-logo-top" src={LOGO_BRANCO} alt="" />
        <div className="hero-content">
          <Campo k={`${pageId}:title`} def="TRAINING REPORT" as="h1" />
          {detalhe !== undefined && <Campo k={`${pageId}:detail`} def={detalhe} className="detail" />}
          <Campo k={`${pageId}:subtitle`} def={subtitulo} className="subtitle" />
        </div>
        <div className="site-footer-link">www.mind4time.com</div>
      </div>
    </Page>
  );
}

export function BannerPage(props: { pageId: string; titulo: string; subtitulo: string; scope: string; trainers: string }) {
  const id = props.pageId;
  const t = useTextosDeck();
  return (
    <Page pageId={id} kind="banner">
      <div className="banner">
        <img className="report-logo-top" src={LOGO_VERDE} alt="" />
        <div className="banner-left">
          <Campo k={`${id}:super`} def="CORPORATE TRAINING" className="banner-super" />
          <Campo k={`${id}:title`} def={props.titulo} as="h1" className="banner-title" />
          <Campo k={`${id}:subtitle`} def={props.subtitulo} className="banner-subtitle" />
          <div className="banner-details">
            <div>
              <strong>{t.scope}:</strong> <Campo k={`${id}:scope`} def={props.scope} as="span" />
            </div>
            <div>
              <strong>{t.trainers}:</strong> <Campo k={`${id}:trainers`} def={props.trainers} as="span" />
            </div>
          </div>
        </div>
      </div>
    </Page>
  );
}

export function CapaSecaoPage({ pageId, sec }: { pageId: string; sec: "assessment" | "evaluation" }) {
  return (
    <Page pageId={pageId} kind="capa" className="hero">
      <img className="bg" src={SECAO_BG[sec]} alt="" />
      <div className="hero">
        <img className="report-logo-top" src={LOGO_BRANCO} alt="" />
        <div className="hero-content">
          <Campo k={`${pageId}:title`} def={SECAO_CAPA[sec]} as="h1" className="section" />
        </div>
      </div>
    </Page>
  );
}

export function EndPage({ pageId }: { pageId: string }) {
  return (
    <Page pageId={pageId} kind="end" className="hero">
      <img className="bg" src={HOURGLASS} alt="" />
      <div className="end-hero">
        <img className="report-logo-top" src={LOGO_BRANCO} alt="" />
        <div className="end-text">www.mind4time.com</div>
      </div>
    </Page>
  );
}

export function ChartPage(props: {
  pageId: string;
  header: string;
  titulo: string;
  bars: DeckBar[];
  orientacao: Orientacao;
  barWidth: number;
  responseCount: number;
  onBarClick?: (question: string) => void;
}) {
  const t = useTextosDeck();
  return (
    <Page pageId={props.pageId} kind="chart">
      <PageHeader pageId={props.pageId} titulo={props.header} />
      <div className="content chart-page">
        <Campo k={`${props.pageId}:title`} def={props.titulo} className="chart-title" />
        <DeckChart data={props.bars} orientacao={props.orientacao} barWidth={props.barWidth} width={920} height={370} onBarClick={props.onBarClick} />
        <div className="chart-responses">
          {t.respostas}: <strong>{props.responseCount}</strong>
        </div>
      </div>
    </Page>
  );
}

export function ParticipantTablePage({
  pageId,
  turma,
  participantes,
  rotulos,
  titulos = {},
}: {
  pageId: string;
  turma: string;
  participantes: Participante[];
  rotulos: Record<string, string>;
  /** Texto completo das perguntas juntadas ("≡chave" → texto), para o title e o cabeçalho sem rótulo. */
  titulos?: Record<string, string>;
}) {
  const t = useTextosDeck();
  const colunas = participantColumns(participantes);
  const medias = participantes.map((p) => p.media).filter((m): m is number => m !== null);
  const mediaGlobal = medias.length ? (medias.reduce((a, b) => a + b, 0) / medias.length).toFixed(1) : "—";
  return (
    <Page pageId={pageId} kind="participantes">
      <PageHeader pageId={pageId} titulo={t.secao.evaluation} />
      <div className="content">
        <div className="eval-table-wrap">
          <Campo k={`${pageId}:title`} def={`${t.individuais}${turma ? ` — ${turma}` : ""}`} className="eval-table-title" />
          <table className="eval-table">
            <thead>
              <tr>
                <th className="participant">{t.participante}</th>
                {colunas.map((q) => (
                  <th key={q} title={titulos[q] ?? q}>
                    {shortEvalHeader(titulos[q] ?? q, rotulos[q])}
                  </th>
                ))}
                <th className="avg-col">{t.media}</th>
              </tr>
            </thead>
            <tbody>
              {participantes.map((p) => (
                <tr key={p.submissionId}>
                  <td className="participant">{p.semNome ? p.nome.replace(/^Participante/, t.participante) : p.nome}</td>
                  {colunas.map((q) => {
                    const v = p.respostas.find((r) => r.question === q)?.value;
                    return <td key={q}>{v ?? "—"}</td>;
                  })}
                  <td className="avg-col">{p.media ?? "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="participant">{t.mediaTurma}</td>
                {colunas.map((q) => (
                  <td key={q}>{mediaColuna(participantes, q)?.toFixed(1) ?? "—"}</td>
                ))}
                <td className="avg-col">{mediaGlobal}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </Page>
  );
}

export function TextPage({ pageId, header, titulo, answers }: { pageId: string; header: string; titulo: string | null; answers: string[] }) {
  return (
    <Page pageId={pageId} kind="texto" className="text-page">
      <PageHeader pageId={pageId} titulo={header} />
      <div className="content text-content">
        <div className="text-question">
          {titulo !== null && <Campo k={`${pageId}:title`} def={titulo} className="text-question-title" />}
          <ListaEditavel k={`${pageId}:answers`} def={answers} />
        </div>
      </div>
    </Page>
  );
}

export function SummaryPage({ pageId, header, question }: { pageId: string; header: string; question: string }) {
  const t = useTextosDeck();
  return (
    <Page pageId={pageId} kind="texto" className="text-page">
      <PageHeader pageId={pageId} titulo={header} />
      <div className="content text-content">
        <div className="text-question">
          <Campo k={`${pageId}:title`} def={`${question} (${t.resumo})`} className="text-question-title" />
          <ListaEditavel k={`${pageId}:answers`} def={[]} />
        </div>
      </div>
    </Page>
  );
}

/** Divide as respostas em páginas medindo a altura real (caixa de 360px), como o antigo:
 * o título só aparece na primeira página da pergunta. */
export function usePaginacao(question: string, answers: string[]): { chunks: string[][] | null; medidor: ReactNode } {
  const [chunks, setChunks] = useState<string[][] | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    let cancelado = false;
    document.fonts.ready.then(() => {
      const box = boxRef.current;
      if (cancelado || !box) return;
      const title = box.querySelector<HTMLElement>(".text-question-title")!;
      const ul = box.querySelector("ul")!;
      title.style.display = "";
      ul.replaceChildren();
      const out: string[][] = [];
      let atual: string[] = [];
      for (const a of answers) {
        const li = document.createElement("li");
        li.textContent = a;
        ul.appendChild(li);
        if (box.scrollHeight > TEXT_BOX_MAX_HEIGHT + 1 && atual.length > 0) {
          out.push(atual);
          atual = [a];
          title.style.display = "none";
          ul.replaceChildren(li);
        } else {
          atual.push(a);
        }
      }
      if (atual.length) out.push(atual);
      setChunks(out);
    });
    return () => {
      cancelado = true;
    };
  }, [answers]);

  const medidor = (
    <div style={{ position: "absolute", left: -10000, top: 0, visibility: "hidden" }} aria-hidden>
      <div className="text-question" ref={boxRef}>
        <div className="text-question-title">{question}</div>
        <ul className="answer-list" />
      </div>
    </div>
  );
  return { chunks, medidor };
}
