import { db } from "./db";

// Regras gerais da Avaliação (iguais para todos os programas), em rse_meta.avaliacao.
// soEscolhidas: só as perguntas abertas escolhidas nas Definições aparecem (por defeito sim).
export interface ConfigAvaliacao {
  soEscolhidas: boolean;
}

export async function lerConfigAvaliacao(): Promise<ConfigAvaliacao> {
  const [row] = (await db()`select value from rse_meta where key = 'avaliacao'`) as { value: Partial<ConfigAvaliacao> }[];
  return { soEscolhidas: row?.value?.soEscolhidas ?? true };
}
