"use client";

// Gráfico de médias por pergunta — barras horizontais (mais legível com perguntas longas do
// que o vertical do m4t-op). Escala fixa 1–5, cor por limiar como no relatório atual.

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, ResponsiveContainer } from "recharts";
import type { QuestionAverage } from "@/lib/report";

export interface QuestionBarChartProps {
  data: QuestionAverage[];
  height?: number;
}

function corPorMedia(media: number): string {
  if (media < 3) return "#EA3323";
  if (media < 4) return "#27828C";
  return "#4CC9C4";
}

function encurtar(pergunta: string, max = 60): string {
  return pergunta.length > max ? `${pergunta.slice(0, max - 1)}…` : pergunta;
}

export default function QuestionBarChart({ data, height }: QuestionBarChartProps) {
  if (data.length === 0) return <p className="text-sm text-gray-400">Sem respostas numéricas neste âmbito.</p>;
  const chartData = data.map((d) => ({ ...d, label: encurtar(d.question) }));

  return (
    <div style={{ height: height ?? Math.max(120, data.length * 32) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0f0f0" />
          <XAxis type="number" domain={[0, 5]} tick={{ fontSize: 11, fill: "#9ca3af" }} />
          <YAxis type="category" dataKey="label" width={280} tick={{ fontSize: 11, fill: "#4b5563" }} />
          <Tooltip
            formatter={(value) => [value, "Média"]}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.question ?? ""}
            contentStyle={{ fontSize: 12, borderRadius: 8 }}
          />
          <Bar dataKey="media" radius={[0, 4, 4, 0]} barSize={16}>
            {chartData.map((d, i) => (
              <Cell key={i} fill={corPorMedia(d.media)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
