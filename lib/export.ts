"use client";

// Export PDF/PPTX do relatório — funcionalidade do ReportStudio original que continua a
// existir aqui (não é opcional, é o próprio output). Rendering livre (Q2 do mapa): PDF por
// captura de imagem (como o legado, html2canvas), PPTX híbrido — imagem para os gráficos,
// nativo (texto/tabela, editável) para banner, tabelas de participantes e perguntas abertas.

import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import PptxGenJS from "pptxgenjs";
import type { Participante } from "./report";

export interface ReportExportData {
  sigla: string;
  programa: string;
  turmas: string[];
  responseCountGlobal: number;
  evaluation: {
    perguntasAbertas: { question: string; answers: string[] }[];
  };
  assessment: {
    perguntasAbertas: { question: string; answers: string[] }[];
  };
  participantesPorTurma: { turma: string; participantes: Participante[]; mediaTurma: number | null }[];
}

function nomeFicheiro(data: ReportExportData, ext: string): string {
  const periodo = data.turmas[0]?.match(/[a-zç]{3}\.?\s*\d{2,4}/i)?.[0]?.replace(/\s+/g, "") ?? "sem-data";
  return `MIND4TIME Training Report ${data.sigla} ${periodo}.${ext}`;
}

/** JPEG a 85%, escala 1.5 — PNG a scale:2 chegou a produzir um PDF de 173 MB (inviável para
 * email). Nítido que chegue para ecrã/impressão sem inflacionar o ficheiro. */
async function captureElement(el: HTMLElement): Promise<string> {
  const canvas = await html2canvas(el, { scale: 1.5, backgroundColor: "#ffffff" });
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** "chart:<título>" e "page:<título>" — ambos viram página de imagem no PDF (como o legado:
 * todas as .page visíveis viram canvas). Só "chart:" vira imagem no PPTX; "page:" (perguntas
 * abertas, tabelas de participantes) o PPTX constrói à parte, nativo, a partir dos dados. */
function parseBlockTitle(raw: string | undefined): { tipo: "chart" | "page"; titulo: string } {
  const [tipo, ...rest] = (raw ?? "").split(":");
  return { tipo: tipo === "chart" ? "chart" : "page", titulo: rest.join(":") };
}

async function captureBlocks(container: HTMLElement, apenas?: "chart"): Promise<{ titulo: string; dataUrl: string }[]> {
  const blocks = Array.from(container.querySelectorAll<HTMLElement>("[data-export-block]"));
  const out: { titulo: string; dataUrl: string }[] = [];
  for (const el of blocks) {
    const { tipo, titulo } = parseBlockTitle(el.dataset.exportBlock);
    if (apenas && tipo !== apenas) continue;
    out.push({ titulo, dataUrl: await captureElement(el) });
  }
  return out;
}

const PAGE_W = 1920;
const PAGE_H = 1080;

export async function exportReportPdf(data: ReportExportData, container: HTMLElement) {
  const blocos = await captureBlocks(container);
  const doc = new jsPDF({ orientation: "landscape", unit: "px", format: [PAGE_W, PAGE_H] });

  // Capa nativa — texto, sem captura.
  doc.setTextColor(0, 130, 140);
  doc.setFontSize(56);
  doc.text("TRAINING REPORT", PAGE_W / 2, PAGE_H / 2 - 40, { align: "center" });
  doc.setTextColor(90, 90, 90);
  doc.setFontSize(28);
  doc.text(`${data.sigla} — ${data.programa}`, PAGE_W / 2, PAGE_H / 2 + 20, { align: "center" });
  doc.setFontSize(16);
  doc.text(`${data.turmas.join(", ")} · ${data.responseCountGlobal} respostas`, PAGE_W / 2, PAGE_H / 2 + 60, { align: "center" });

  for (const bloco of blocos) {
    doc.addPage([PAGE_W, PAGE_H], "landscape");
    const img = new Image();
    img.src = bloco.dataUrl;
    await new Promise((resolve) => (img.onload = resolve));
    const margin = 60;
    const maxW = PAGE_W - margin * 2;
    const maxH = PAGE_H - margin * 2 - 60;
    const ratio = Math.min(maxW / img.width, maxH / img.height);
    const w = img.width * ratio;
    const h = img.height * ratio;
    doc.setTextColor(0, 130, 140);
    doc.setFontSize(20);
    doc.text(bloco.titulo, margin, margin - 10);
    doc.addImage(bloco.dataUrl, "JPEG", (PAGE_W - w) / 2, margin + 30, w, h);
  }

  doc.addPage([PAGE_W, PAGE_H], "landscape");
  doc.setTextColor(150, 150, 150);
  doc.setFontSize(18);
  doc.text("www.mind4time.com", PAGE_W / 2, PAGE_H / 2, { align: "center" });

  doc.save(nomeFicheiro(data, "pdf"));
}

export async function exportReportPptx(data: ReportExportData, container: HTMLElement) {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "REPORT_16_9", width: 10, height: 5.625 });
  pptx.layout = "REPORT_16_9";

  const hero = pptx.addSlide();
  hero.addText("TRAINING REPORT", { x: 0.5, y: 1.8, w: 9, h: 1, fontSize: 36, bold: true, color: "00828C", align: "center" });
  hero.addText(`${data.sigla} — ${data.programa}`, { x: 0.5, y: 2.8, w: 9, h: 0.6, fontSize: 20, color: "393839", align: "center" });
  hero.addText(`${data.turmas.join(", ")} · ${data.responseCountGlobal} respostas`, {
    x: 0.5,
    y: 3.4,
    w: 9,
    h: 0.4,
    fontSize: 13,
    color: "808080",
    align: "center",
  });

  const charts = await captureBlocks(container, "chart");
  for (const bloco of charts) {
    const slide = pptx.addSlide();
    slide.addText(bloco.titulo, { x: 0.3, y: 0.15, w: 9.4, h: 0.4, fontSize: 16, bold: true, color: "00828C" });
    slide.addImage({ data: bloco.dataUrl, x: 0.3, y: 0.65, w: 9.4, h: 4.7, sizing: { type: "contain", w: 9.4, h: 4.7 } });
  }

  for (const grupo of data.participantesPorTurma) {
    if (grupo.participantes.length === 0) continue;
    const slide = pptx.addSlide();
    slide.addText(`Avaliações Individuais — ${grupo.turma}`, { x: 0.3, y: 0.15, w: 7, h: 0.4, fontSize: 16, bold: true, color: "00828C" });
    if (grupo.mediaTurma !== null) {
      slide.addText(`Média da turma: ${grupo.mediaTurma}`, { x: 7.3, y: 0.15, w: 2.4, h: 0.4, fontSize: 13, bold: true, color: "00828C", align: "right" });
    }
    const rows: PptxGenJS.TableRow[] = [
      [
        { text: "Participante", options: { bold: true, color: "808080", fontSize: 10 } },
        { text: "Média", options: { bold: true, color: "808080", fontSize: 10 } },
      ],
      ...grupo.participantes.map((p) => [
        { text: p.nome, options: { fontSize: 11 } },
        { text: String(p.media ?? "—"), options: { fontSize: 11, bold: true } },
      ]),
    ];
    slide.addTable(rows, { x: 0.3, y: 0.7, w: 9.4, border: { type: "solid", color: "E5E7EB", pt: 0.5 }, autoPage: true });
  }

  const perguntasAbertas = [...data.assessment.perguntasAbertas, ...data.evaluation.perguntasAbertas];
  for (const p of perguntasAbertas) {
    const slide = pptx.addSlide();
    slide.addText(p.question, { x: 0.3, y: 0.15, w: 9.4, h: 0.5, fontSize: 15, bold: true, color: "00828C" });
    slide.addText(p.answers.map((a) => `• ${a}`).join("\n"), { x: 0.3, y: 0.75, w: 9.4, h: 4.6, fontSize: 10, color: "393839", valign: "top" });
  }

  const end = pptx.addSlide();
  end.addText("www.mind4time.com", { x: 0.5, y: 2.6, w: 9, h: 0.5, fontSize: 16, color: "808080", align: "center" });

  await pptx.writeFile({ fileName: nomeFicheiro(data, "pptx") });
}
