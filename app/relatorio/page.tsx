"use client";

// Relatório — mesmo conteúdo do m4t-op (secções assessment/evaluation, gráficos global +
// por turma, tabela de avaliações individuais, perguntas abertas, export PDF/PPTX),
// rendering livre (Q2 do mapa). Export é funcionalidade do relatório, não um extra.

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import QuestionBarChart from "@/components/QuestionBarChart";
import type { QuestionAverage } from "@/lib/report";
import { exportReportPdf, exportReportPptx } from "@/lib/export";

interface Secao {
  global: { averages: QuestionAverage[]; responseCount: number };
  porTurma: { turma: string; averages: QuestionAverage[]; responseCount: number }[];
  perguntasAbertas: { question: string; answers: string[] }[];
}

interface Participante {
  submissionId: string;
  nome: string;
  respostas: { question: string; value: number }[];
  media: number | null;
}

interface TurmaInfo {
  turma: string;
  formador: string | null;
  sessaoInicio: string | null;
  sessaoFim: string | null;
  fonte: "override" | "contrato" | "pendente";
}

interface ReportData {
  sigla: string;
  programa: string;
  turmas: string[];
  turmasInfo: TurmaInfo[];
  responseCountGlobal: number;
  assessment: Secao;
  evaluation: Secao;
  participantesPorTurma: { turma: string; participantes: Participante[]; mediaTurma: number | null }[];
}

function fmtPeriodo(t: TurmaInfo): string {
  if (t.fonte === "pendente") return "por confirmar";
  const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-PT", { month: "short", year: "2-digit" }) : null);
  const ini = fmt(t.sessaoInicio);
  const fim = fmt(t.sessaoFim);
  const periodo = ini && fim ? (ini === fim ? ini : `${ini} – ${fim}`) : null;
  const formador = t.formador ?? "por confirmar";
  return periodo ? `${formador} · ${periodo}` : formador;
}

function TurmasInfoLine({ turmasInfo }: { turmasInfo: TurmaInfo[] }) {
  if (turmasInfo.length === 0) return null;
  return (
    <ul className="text-xs text-gray-500 mt-2 space-y-0.5">
      {turmasInfo.map((t) => (
        <li key={t.turma} className={t.fonte === "pendente" ? "text-amber-600" : undefined}>
          <span className="font-medium text-gray-600">{t.turma}</span> — {fmtPeriodo(t)}
        </li>
      ))}
    </ul>
  );
}

function SectionBlock({ titulo, secao }: { titulo: string; secao: Secao }) {
  if (secao.global.responseCount === 0 && secao.global.averages.length === 0) return null;
  return (
    <section className="space-y-6">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>{titulo}</h2>
        <span className="text-xs text-gray-400">{secao.global.responseCount} respostas</span>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-4" data-export-block={`chart:${titulo} — Global`}>
        <h3 className="text-xs uppercase tracking-wide text-gray-500 mb-3">Global</h3>
        <QuestionBarChart data={secao.global.averages} />
      </div>

      {secao.porTurma.map((t) => (
        <div key={t.turma} className="bg-white rounded-xl shadow-sm p-4" data-export-block={`chart:${titulo} — ${t.turma}`}>
          <h3 className="text-xs uppercase tracking-wide text-gray-500 mb-3">
            {t.turma} <span className="normal-case text-gray-400">· {t.responseCount} respostas</span>
          </h3>
          <QuestionBarChart data={t.averages} />
        </div>
      ))}

      {secao.perguntasAbertas.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm p-4 space-y-4" data-export-block={`page:${titulo} — Perguntas abertas`}>
          <h3 className="text-xs uppercase tracking-wide text-gray-500">Perguntas abertas</h3>
          {secao.perguntasAbertas.map((p) => (
            <div key={p.question}>
              <p className="text-sm font-medium text-gray-700 mb-1">{p.question}</p>
              <ul className="space-y-1">
                {p.answers.map((a, i) => (
                  <li key={i} className="text-sm text-gray-600 border-t border-gray-100 pt-1 first:border-0 first:pt-0">{a}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function ParticipantTables({ grupos }: { grupos: ReportData["participantesPorTurma"] }) {
  const comDados = grupos.filter((g) => g.participantes.length > 0);
  if (comDados.length === 0) return null;
  return (
    <section className="space-y-6">
      <h2 className="text-lg font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>Avaliações individuais</h2>
      {comDados.map((g) => (
        <div key={g.turma} className="bg-white rounded-xl shadow-sm p-4 overflow-x-auto" data-export-block={`page:Avaliações individuais — ${g.turma}`}>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs uppercase tracking-wide text-gray-500">{g.turma}</h3>
            {g.mediaTurma !== null && (
              <span className="text-sm font-bold" style={{ color: BRAND.teal }}>Média da turma: {g.mediaTurma}</span>
            )}
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-400 uppercase tracking-wide">
                <th className="py-1 pr-4">Participante</th>
                <th className="py-1">Média</th>
              </tr>
            </thead>
            <tbody>
              {g.participantes.map((p) => (
                <tr key={p.submissionId} className="border-t border-gray-100">
                  <td className="py-1.5 pr-4 text-gray-700">{p.nome}</td>
                  <td className="py-1.5 font-medium text-gray-800">{p.media ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}

function RelatorioConteudo() {
  const params = useSearchParams();
  const sigla = params.get("sigla");
  const programa = params.get("programa");
  const turmas = params.getAll("turma");

  const [data, setData] = useState<ReportData | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [exportando, setExportando] = useState<"pdf" | "pptx" | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  async function handleExport(tipo: "pdf" | "pptx") {
    if (!data || !containerRef.current) return;
    setExportando(tipo);
    try {
      if (tipo === "pdf") await exportReportPdf(data, containerRef.current);
      else await exportReportPptx(data, containerRef.current);
    } catch {
      setErro(`Erro ao gerar o ${tipo.toUpperCase()}.`);
    } finally {
      setExportando(null);
    }
  }

  useEffect(() => {
    if (!sigla || !programa) return;
    const qs = new URLSearchParams({ sigla, programa });
    turmas.forEach((t) => qs.append("turma", t));
    fetch(`/api/report/data?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => (d.error ? setErro(d.error) : setData(d)))
      .catch(() => setErro("Erro ao carregar o relatório."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sigla, programa, turmas.join(",")]);

  if (!sigla || !programa) return <p className="text-sm text-red-500">Falta sigla/programa na URL.</p>;
  if (erro) return <p className="text-sm text-red-500">{erro}</p>;
  if (!data) return <p className="text-sm text-gray-400">A carregar…</p>;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      <header className="bg-white rounded-2xl shadow-sm p-6 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-400 mb-1">Training Report</p>
          <h1 className="text-2xl font-bold" style={{ color: BRAND.teal }}>{data.sigla} — {data.programa}</h1>
          <p className="text-sm text-gray-500 mt-1">
            {data.turmas.join(", ")} · {data.responseCountGlobal} respostas no total
          </p>
          <TurmasInfoLine turmasInfo={data.turmasInfo} />
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => handleExport("pdf")}
            disabled={exportando !== null}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition disabled:opacity-50"
          >
            {exportando === "pdf" ? "A gerar PDF…" : "Download PDF"}
          </button>
          <button
            onClick={() => handleExport("pptx")}
            disabled={exportando !== null}
            className="px-3 py-1.5 rounded-lg text-white text-sm font-medium transition hover:opacity-90 disabled:opacity-50"
            style={{ background: BRAND.teal }}
          >
            {exportando === "pptx" ? "A gerar PPTX…" : "Download PPTX"}
          </button>
        </div>
      </header>

      <div ref={containerRef} className="space-y-8">
        <SectionBlock titulo="Training Assessment" secao={data.assessment} />
        <SectionBlock titulo="Training Evaluation" secao={data.evaluation} />
        <ParticipantTables grupos={data.participantesPorTurma} />
      </div>

      <footer className="text-center text-xs text-gray-400 pt-8">www.mind4time.com</footer>
    </div>
  );
}

export default function RelatorioPage() {
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto mb-4">
        <Link href="/" className="text-sm text-gray-400 hover:text-gray-600">← voltar ao seletor</Link>
      </div>
      <Suspense fallback={<p className="text-sm text-gray-400 text-center">A carregar…</p>}>
        <RelatorioConteudo />
      </Suspense>
    </main>
  );
}
