"use client";

// Gráfico de uma página do deck — réplica do antigo (ECharts) em recharts:
// vertical = barras com rótulo rodado 53° e valor em cima; horizontal (evaluation por defeito)
// = rótulos em maiúsculas à esquerda e o valor numa coluna fixa à direita. Escala 1–5.
// Tamanho fixo (a página é 960×540) — sem ResponsiveContainer, para o html2canvas apanhar igual.

import { BarChart, Bar, XAxis, YAxis, Cell, LabelList, Tooltip } from "recharts";
import type { Orientacao } from "@/lib/report-deck";

export interface DeckBar {
  question: string;
  /** Texto completo para o tooltip (perguntas juntadas chamam-se "≡chave"). */
  titulo?: string;
  label: string;
  media: number;
  cor: string;
}

interface Props {
  data: DeckBar[];
  orientacao: Orientacao;
  barWidth: number;
  width: number;
  height: number;
  onBarClick?: (question: string) => void;
}

function encurtar(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export default function DeckChart({ data, orientacao, barWidth, width, height, onBarClick }: Props) {
  if (data.length === 0) {
    return <p style={{ marginTop: 160, color: "#666", fontSize: 13 }}>Sem perguntas selecionadas neste gráfico.</p>;
  }
  const click = (_: unknown, index: number) => onBarClick?.(data[index].question);

  if (orientacao === "horizontal") {
    const marginRight = 60;
    const plotRight = width - marginRight;
    const rows = data.map((d) => ({ ...d, eixo: encurtar(d.label.toUpperCase(), 28) }));
    return (
      <BarChart width={width} height={height} data={rows} layout="vertical" margin={{ top: 20, bottom: 30, left: 10, right: marginRight }}>
        <XAxis type="number" domain={[1, 5]} hide />
        <YAxis type="category" dataKey="eixo" width={200} tickLine={false} axisLine={false} tick={{ fontSize: 15, fill: "#000" }} />
        <Tooltip formatter={(v) => [Number(v).toFixed(1), "Média"]} labelFormatter={(_, p) => p?.[0]?.payload?.titulo ?? p?.[0]?.payload?.question ?? ""} />
        <Bar dataKey="media" barSize={barWidth} onClick={click} isAnimationActive={false}>
          {rows.map((d) => (
            <Cell key={d.question} fill={d.cor} />
          ))}
          <LabelList
            dataKey="media"
            content={(p) => {
              const y = Number(p.y ?? 0) + Number(p.height ?? 0) / 2;
              return (
                <text x={plotRight + 10} y={y} dominantBaseline="middle" fontSize={16} fill="#000">
                  {Number(p.value).toFixed(1)}
                </text>
              );
            }}
          />
        </Bar>
      </BarChart>
    );
  }

  const rows = data.map((d) => ({ ...d, eixo: encurtar(d.label, 45) }));
  return (
    <BarChart width={width} height={height} data={rows} margin={{ top: 24, bottom: 0, left: 90, right: 40 }}>
      <XAxis dataKey="eixo" interval={0} angle={-53} textAnchor="end" height={130} tickLine={false} axisLine={false} tick={{ fontSize: 9, fill: "#000" }} />
      <YAxis domain={[1, 5]} hide />
      <Tooltip formatter={(v) => [Number(v).toFixed(1), "Média"]} labelFormatter={(_, p) => p?.[0]?.payload?.titulo ?? p?.[0]?.payload?.question ?? ""} />
      <Bar dataKey="media" barSize={barWidth} onClick={click} isAnimationActive={false}>
        {rows.map((d) => (
          <Cell key={d.question} fill={d.cor} />
        ))}
        <LabelList dataKey="media" position="top" fontSize={10} fill="#000" formatter={(v) => Number(v).toFixed(1)} />
      </Bar>
    </BarChart>
  );
}
