// Semáforo real → objetivo M4T. <80% vermelho · 80–99% amarelo · ≥100% verde.
// Helper partilhado — nunca duplicar esta lógica de cor pelos componentes.

export type TargetTone = "red" | "amber" | "green";

export function targetTone(actual: number, target: number): TargetTone {
  if (target <= 0) return "green";
  const r = actual / target;
  return r >= 1 ? "green" : r >= 0.8 ? "amber" : "red";
}

export const toneText = {
  red: "text-red-600",
  amber: "text-amber-600",
  green: "text-green-600",
} as const;
