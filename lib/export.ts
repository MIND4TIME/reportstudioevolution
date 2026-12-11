"use client";

// Export PDF/PPTX do deck — paridade com o report.html do m4t-op.
// Lê o DOM das páginas (.page[data-kind]) para apanhar as edições em ecrã e as páginas apagadas.
// PDF: cada página → imagem 1920×1080 (html2canvas, como o antigo; JPEG para não inflacionar).
// PPTX: nativo e editável, porte direto dos renderers do antigo (cabeçalho, tabela, barras em
// formas, bullets, capas com imagem de fundo).

import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import PptxGenJS from "pptxgenjs";
import { REPORT } from "./brand";
import type { DeckBar } from "@/components/report/DeckChart";
import type { Orientacao } from "./report-deck";

export interface ChartExport {
  titulo: string;
  orientacao: Orientacao;
  bars: DeckBar[];
  responseCount: number;
}

const PPT_FONT = "Roboto";
const hex = (c: string) => c.replace("#", "").toUpperCase();

function paginas(deck: HTMLElement): HTMLElement[] {
  return Array.from(deck.querySelectorAll<HTMLElement>(".page[data-kind]"));
}

const txt = (el: ParentNode, sel: string) => (el.querySelector(sel)?.textContent ?? "").trim();

export async function exportDeckPdf(deck: HTMLElement, fileName: string) {
  const doc = new jsPDF({ orientation: "landscape", unit: "px", format: [1920, 1080] });
  const pages = paginas(deck);
  for (let i = 0; i < pages.length; i++) {
    const canvas = await html2canvas(pages[i], { scale: 2, backgroundColor: "#ffffff", useCORS: true });
    if (i > 0) doc.addPage([1920, 1080], "landscape");
    doc.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 1920, 1080);
  }
  doc.save(fileName);
}

// ── imagens (logo/fundos) como dataURL, com dimensões para "contain" ──────────────────────
interface Img {
  data: string;
  w: number;
  h: number;
}
const cacheImg = new Map<string, Promise<Img | null>>();

/** Fundos (fotos, sem transparência) vão em JPEG — em PNG o PPTX passava os 10 MB. Logos em PNG. */
function carregarImagem(src: string): Promise<Img | null> {
  const jpeg = src.endsWith("-bg.png");
  if (!cacheImg.has(src)) {
    cacheImg.set(
      src,
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement("canvas");
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          c.getContext("2d")!.drawImage(img, 0, 0);
          const data = jpeg ? c.toDataURL("image/jpeg", 0.85) : c.toDataURL("image/png");
          resolve({ data, w: img.naturalWidth, h: img.naturalHeight });
        };
        img.onerror = () => resolve(null);
        img.src = src;
      }),
    );
  }
  return cacheImg.get(src)!;
}

async function imagemContain(slide: PptxGenJS.Slide, src: string | null | undefined, box: { x: number; y: number; w: number; h: number }) {
  if (!src) return;
  const img = await carregarImagem(src);
  if (!img) return;
  const r = img.w / img.h;
  let w = box.w;
  let h = box.h;
  if (r > box.w / box.h) h = w / r;
  else w = h * r;
  slide.addImage({ data: img.data, x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h });
}

const srcOf = (pg: HTMLElement, sel: string) => pg.querySelector<HTMLImageElement>(sel)?.getAttribute("src");

async function cabecalho(slide: PptxGenJS.Slide, pg: HTMLElement) {
  slide.background = { color: "FFFFFF" };
  slide.addShape("rect", { x: 0, y: 0, w: 10, h: 0.52, fill: { color: hex(REPORT.headerPptx) }, line: { color: hex(REPORT.headerPptx) } });
  await imagemContain(slide, srcOf(pg, ".header img"), { x: 0.16, y: 0.03, w: 1.65, h: 0.45 });
  slide.addText(txt(pg, ".section-title").toUpperCase(), { x: 0.4, y: 0.12, w: 9.2, h: 0.25, align: "right", bold: true, color: "FFFFFF", fontFace: PPT_FONT, fontSize: 12 });
}

async function slideTabela(slide: PptxGenJS.Slide, pg: HTMLElement) {
  await cabecalho(slide, pg);
  slide.addText(txt(pg, ".eval-table-title"), { x: 0.55, y: 0.72, w: 8.9, h: 0.4, align: "center", bold: true, color: hex(REPORT.teal), fontFace: PPT_FONT, fontSize: 18 });
  const table = pg.querySelector("table");
  if (!table) return;
  const cell = (el: Element) => (el.textContent ?? "").trim();
  const ths = Array.from(table.querySelectorAll("thead th"));
  const ncols = ths.length;
  const rows: PptxGenJS.TableRow[] = [
    ths.map((th, i) => ({ text: cell(th), options: { bold: true, color: "FFFFFF", fill: { color: hex(REPORT.teal) }, align: i === 0 ? "left" : "center" } })),
    ...Array.from(table.querySelectorAll("tbody tr")).map((tr) =>
      Array.from(tr.children).map((td, i) => ({ text: cell(td), options: { align: i === 0 ? ("left" as const) : ("center" as const), color: "222222" } })),
    ),
    ...Array.from(table.querySelectorAll("tfoot tr")).map((tr) =>
      Array.from(tr.children).map((td, i) => ({
        text: cell(td),
        options: { bold: true, align: i === 0 ? ("left" as const) : ("center" as const), color: "1C6B70", fill: { color: "DFF0F0" } },
      })),
    ),
  ];
  const totalW = 9.0;
  const firstW = Math.min(2.4, totalW * 0.28);
  const restW = (totalW - firstW) / Math.max(1, ncols - 1);
  const fontSize = rows.length > 16 ? 8 : rows.length > 12 ? 9 : 10;
  slide.addTable(rows, {
    x: 0.5,
    y: 1.25,
    w: totalW,
    colW: [firstW, ...Array(Math.max(0, ncols - 1)).fill(restW)],
    fontFace: PPT_FONT,
    fontSize,
    border: { type: "solid", pt: 0.5, color: "CFE0E1" },
    valign: "middle",
    autoPage: false,
  });
}

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

async function slideGrafico(slide: PptxGenJS.Slide, pg: HTMLElement, chart: ChartExport) {
  await cabecalho(slide, pg);
  const titulo = txt(pg, ".chart-title");
  if (titulo) slide.addText(titulo, { x: 0.6, y: 0.86, w: 8.8, h: 0.32, align: "center", bold: true, color: "3B3B3B", fontFace: PPT_FONT, fontSize: 18 });
  const data = chart.bars.slice(0, 18);
  if (!data.length) {
    slide.addText("Sem dados para este gráfico.", { x: 1, y: 2.4, w: 8, h: 0.4, align: "center", color: "666666", fontFace: PPT_FONT, fontSize: 13 });
  } else if (chart.orientacao === "horizontal") {
    const barsX = 3.15;
    const rowH = clamp(2.95 / data.length, 0.34, 0.68);
    const barH = rowH * 0.62;
    data.forEach((d, i) => {
      const y = 1.3 + i * rowH;
      const barW = Math.max(0.06, 5.35 * clamp((d.media - 1) / 4, 0, 1));
      slide.addText(d.label.toUpperCase(), { x: 0.5, y: y - 0.01, w: 2.55, h: rowH, align: "right", color: "000000", fontFace: PPT_FONT, fontSize: 11 });
      slide.addShape("roundRect", { x: barsX, y: y + (rowH - barH) / 2, w: barW, h: barH, rectRadius: 0.02, fill: { color: hex(d.cor) }, line: { color: hex(d.cor) } });
      slide.addText(d.media.toFixed(1), { x: barsX + barW + 0.08, y, w: 0.5, h: rowH, color: "000000", fontFace: PPT_FONT, fontSize: 11 });
    });
  } else {
    const left = 1.15;
    const top = 1.55;
    const areaW = 7.7;
    const areaH = 1.95;
    const gap = 0.11;
    const barW = Math.max(0.12, (areaW - gap * (data.length - 1)) / data.length);
    data.forEach((d, i) => {
      const h = Math.max(0.06, areaH * clamp((d.media - 1) / 4, 0, 1));
      const x = left + i * (barW + gap);
      const y = top + (areaH - h);
      slide.addShape("rect", { x, y, w: barW, h, fill: { color: hex(d.cor) }, line: { color: hex(d.cor) } });
      slide.addText(d.media.toFixed(1), { x, y: y - 0.18, w: barW, h: 0.14, align: "center", color: "000000", fontFace: PPT_FONT, fontSize: 8.5 });
      slide.addText(d.label.toUpperCase(), { x: x - 0.05, y: top + areaH + 0.02, w: 0.84, h: 0.96, color: "1A1A1A", fontFace: PPT_FONT, fontSize: 7.1, rotate: -52, valign: "top" });
    });
  }
  slide.addText(txt(pg, ".chart-responses"), { x: 0.5, y: 4.72, w: 9, h: 0.25, align: "center", color: "000000", fontFace: PPT_FONT, fontSize: 11.5 });
}

async function slideTexto(slide: PptxGenJS.Slide, pg: HTMLElement) {
  await cabecalho(slide, pg);
  const titulo = txt(pg, ".text-question-title");
  if (titulo) slide.addText(titulo, { x: 0.55, y: 0.78, w: 8.9, h: 0.45, bold: true, color: hex(REPORT.header), fontFace: PPT_FONT, fontSize: 17 });
  const items = Array.from(pg.querySelectorAll(".answer-list > li"))
    .map((li) => (li.textContent ?? "").trim())
    .filter(Boolean);
  if (!items.length) {
    slide.addText("Sem respostas.", { x: 0.7, y: 1.45, w: 8.6, h: 0.3, color: "666666", fontFace: PPT_FONT, fontSize: 12 });
    return;
  }
  const runs: PptxGenJS.TextProps[] = [];
  items.forEach((item, i) => {
    runs.push({ text: `• ${item}`, options: { breakLine: true } });
    if (i < items.length - 1) runs.push({ text: " ", options: { breakLine: true, fontSize: 7 } });
  });
  slide.addText(runs, { x: 0.75, y: titulo ? 1.45 : 0.85, w: 8.6, h: 3.7, color: "1F1F1F", fontFace: PPT_FONT, fontSize: 12, valign: "top" });
}

async function slideBanner(slide: PptxGenJS.Slide, pg: HTMLElement) {
  slide.background = { color: "FFFFFF" };
  const left = 2.25;
  const w = 5.7;
  await imagemContain(slide, srcOf(pg, ".report-logo-top"), { x: 3.0, y: 0.55, w: 4.0, h: 0.8 });
  slide.addText(txt(pg, ".banner-super"), { x: left, y: 1.45, w, h: 0.28, color: "444444", fontFace: PPT_FONT, fontSize: 12 });
  slide.addText(txt(pg, ".banner-title"), { x: left, y: 1.86, w, h: 0.6, color: "2C8D96", fontFace: PPT_FONT, fontSize: 31, bold: true });
  slide.addText(txt(pg, ".banner-subtitle"), { x: left, y: 2.46, w, h: 0.4, color: "1F2C30", fontFace: PPT_FONT, fontSize: 16 });
  const linhas = Array.from(pg.querySelectorAll(".banner-details > div")).map((d) => (d.textContent ?? "").trim());
  const runs: PptxGenJS.TextProps[] = [];
  linhas.forEach((l, i) => {
    const c = l.indexOf(":");
    const after = { breakLine: true, paraSpaceAfterPt: i === linhas.length - 1 ? 0 : 5 };
    if (c >= 0) {
      runs.push({ text: l.slice(0, c + 1), options: { bold: true } });
      runs.push({ text: ` ${l.slice(c + 1).trim()}`, options: after });
    } else runs.push({ text: l, options: after });
  });
  if (runs.length) slide.addText(runs, { x: left, y: 3.45, w, h: 1.2, color: "2F2F2F", fontFace: PPT_FONT, fontSize: 14 });
}

async function slideHero(slide: PptxGenJS.Slide, pg: HTMLElement) {
  slide.background = { color: "1D5E63" };
  const bg = srcOf(pg, ".bg");
  if (bg) {
    const img = await carregarImagem(bg);
    if (img) slide.addImage({ data: img.data, x: 0, y: 0, w: 10, h: 5.625, sizing: { type: "cover", w: 10, h: 5.625 } });
  }
  if (pg.dataset.kind === "end") {
    await imagemContain(slide, srcOf(pg, ".report-logo-top"), { x: 3.75, y: 2.0, w: 2.5, h: 0.8 });
    slide.addText(txt(pg, ".end-text"), { x: 1.5, y: 2.95, w: 7, h: 0.3, align: "center", color: "FFFFFF", fontFace: PPT_FONT, fontSize: 14 });
    return;
  }
  await imagemContain(slide, srcOf(pg, ".report-logo-top"), { x: 3.75, y: 0.9, w: 2.5, h: 0.8 });
  const titulo = txt(pg, ".hero-content h1");
  const sub = txt(pg, ".hero-content .subtitle");
  const rodape = txt(pg, ".site-footer-link");
  if (titulo) slide.addText(titulo, { x: 0.6, y: 2.15, w: 8.8, h: 0.7, align: "center", color: "FFFFFF", fontFace: PPT_FONT, fontSize: 39, bold: true });
  // Linha "cliente — programas": só na capa geral do relatório combinado (ADR 0003).
  const detalhe = txt(pg, ".hero-content .detail");
  if (detalhe) slide.addText(detalhe, { x: 0.6, y: 2.9, w: 8.8, h: 0.36, align: "center", color: "FFFFFF", fontFace: PPT_FONT, fontSize: 20, bold: true });
  if (sub) slide.addText(sub, { x: 1.2, y: detalhe ? 3.35 : 2.95, w: 7.6, h: 0.32, align: "center", color: "FFFFFF", fontFace: PPT_FONT, fontSize: 17 });
  if (rodape) slide.addText(rodape, { x: 1.5, y: 5.15, w: 7, h: 0.22, align: "center", color: "FFFFFF", fontFace: PPT_FONT, fontSize: 11 });
}

/** chartOf recebe o data-page-id tal como está no DOM (no combinado, com o prefixo do bloco). */
export async function exportDeckPptx(deck: HTMLElement, chartOf: (pageId: string) => ChartExport | undefined, fileName: string) {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "REPORT_16_9", width: 10, height: 5.625 });
  pptx.layout = "REPORT_16_9";
  pptx.author = "MIND4TIME";
  pptx.subject = "Training Report";
  pptx.title = "Training Report";

  for (const pg of paginas(deck)) {
    const slide = pptx.addSlide();
    const kind = pg.dataset.kind;
    if (kind === "participantes") await slideTabela(slide, pg);
    else if (kind === "chart") {
      const chart = chartOf(pg.dataset.pageId ?? "");
      if (chart) await slideGrafico(slide, pg, chart);
    } else if (kind === "texto") await slideTexto(slide, pg);
    else if (kind === "banner") await slideBanner(slide, pg);
    else await slideHero(slide, pg); // hero, capa, end
  }
  await pptx.writeFile({ fileName });
}
