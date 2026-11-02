"use client";

// Páginas 16:9 do relatório — uma componente por tipo de página do report.html antigo.
// Os textos são editáveis em ecrã (contentEditable, como o antigo); o export lê o DOM, por
// isso o que se edita é o que sai no PDF/PPTX. Estilos em app/relatorio/deck.css.

/* eslint-disable @next/next/no-img-element -- html2canvas precisa de <img> simples */

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import DeckChart, { type DeckBar } from "./DeckChart";
import type { Participante } from "@/lib/report";
import { SECAO_BG, SECAO_CAPA, shortEvalHeader, participantColumns, mediaColuna, type Orientacao } from "@/lib/report-deck";

const LOGO_BRANCO = "/report/logo-branco.png";
const LOGO_VERDE = "/report/logo-verde.png";
const HOURGLASS = "/report/hourglass-bg.png";
const TEXT_BOX_MAX_HEIGHT = 360;

const editable = { contentEditable: true, suppressContentEditableWarning: true, spellCheck: true } as const;

/** Enter numa lista editável cria um novo ponto (como o antigo). */
function novaLinhaNaLista(e: KeyboardEvent<HTMLUListElement>) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  document.execCommand("insertHTML", false, "<li><br></li>");
}

function PageHeader({ titulo }: { titulo: string }) {
  return (
    <div className="header">
      <img src={LOGO_BRANCO} alt="" />
      <div className="section-title" {...editable}>
        {titulo}
      </div>
    </div>
  );
}

type PageProps = { pageId: string; kind: string; children: ReactNode; className?: string };

function Page({ pageId, kind, children, className }: PageProps) {
  return (
    <div className={`page ${className ?? ""}`} data-page-id={pageId} data-kind={kind}>
      {children}
    </div>
  );
}

export function HeroPage({ pageId, subtitulo }: { pageId: string; subtitulo: string }) {
  return (
    <Page pageId={pageId} kind="hero" className="hero">
      <img className="bg" src={HOURGLASS} alt="" />
      <div className="hero">
        <img className="report-logo-top" src={LOGO_BRANCO} alt="" />
        <div className="hero-content">
          <h1 {...editable}>TRAINING REPORT</h1>
          <div className="subtitle" {...editable}>
            {subtitulo}
          </div>
        </div>
        <div className="site-footer-link">www.mind4time.com</div>
      </div>
    </Page>
  );
}

export function BannerPage(props: { pageId: string; titulo: string; subtitulo: string; scope: string; trainers: string }) {
  return (
    <Page pageId={props.pageId} kind="banner">
      <div className="banner">
        <img className="report-logo-top" src={LOGO_VERDE} alt="" />
        <div className="banner-left">
          <div className="banner-super" {...editable}>
            CORPORATE TRAINING
          </div>
          <h1 className="banner-title" {...editable}>
            {props.titulo}
          </h1>
          <div className="banner-subtitle" {...editable}>
            {props.subtitulo}
          </div>
          <div className="banner-details">
            <div>
              <strong>Scope Temporal:</strong> <span {...editable}>{props.scope}</span>
            </div>
            <div>
              <strong>Trainers:</strong> <span {...editable}>{props.trainers}</span>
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
          <h1 className="section" {...editable}>
            {SECAO_CAPA[sec]}
          </h1>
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
  onBarClick: (question: string) => void;
}) {
  return (
    <Page pageId={props.pageId} kind="chart">
      <PageHeader titulo={props.header} />
      <div className="content chart-page">
        <div className="chart-title" {...editable}>
          {props.titulo}
        </div>
        <DeckChart data={props.bars} orientacao={props.orientacao} barWidth={props.barWidth} width={920} height={370} onBarClick={props.onBarClick} />
        <div className="chart-responses">
          NÚMERO DE RESPOSTAS: <strong>{props.responseCount}</strong>
        </div>
      </div>
    </Page>
  );
}

export function ParticipantTablePage({ pageId, turma, participantes }: { pageId: string; turma: string; participantes: Participante[] }) {
  const colunas = participantColumns(participantes);
  const medias = participantes.map((p) => p.media).filter((m): m is number => m !== null);
  const mediaGlobal = medias.length ? (medias.reduce((a, b) => a + b, 0) / medias.length).toFixed(1) : "—";
  return (
    <Page pageId={pageId} kind="participantes">
      <PageHeader titulo="Avaliação" />
      <div className="content">
        <div className="eval-table-wrap">
          <div className="eval-table-title" {...editable}>
            Avaliações Individuais{turma ? ` — ${turma}` : ""}
          </div>
          <table className="eval-table">
            <thead>
              <tr>
                <th className="participant">Participante</th>
                {colunas.map((q) => (
                  <th key={q} title={q}>
                    {shortEvalHeader(q)}
                  </th>
                ))}
                <th className="avg-col">Média</th>
              </tr>
            </thead>
            <tbody>
              {participantes.map((p) => (
                <tr key={p.submissionId}>
                  <td className="participant">{p.nome}</td>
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
                <td className="participant">Média da turma</td>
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
      <PageHeader titulo={header} />
      <div className="content text-content">
        <div className="text-question">
          {titulo !== null && (
            <div className="text-question-title" {...editable}>
              {titulo}
            </div>
          )}
          <ul className="answer-list" {...editable} onKeyDown={novaLinhaNaLista}>
            {answers.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </div>
      </div>
    </Page>
  );
}

export function SummaryPage({ pageId, header, question }: { pageId: string; header: string; question: string }) {
  return (
    <Page pageId={pageId} kind="texto" className="text-page">
      <PageHeader titulo={header} />
      <div className="content text-content">
        <div className="text-question">
          <div className="text-question-title" {...editable}>
            {question} (RESUMO)
          </div>
          <ul className="answer-list" {...editable} onKeyDown={novaLinhaNaLista}>
            <li />
          </ul>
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
