// Fusão formador/datas — override humano (rse_turma_overrides, base própria) sempre vence o
// derivado do contrato (rse_contract.turma_info, produção real). Nunca o contrário: escrever
// aqui não contamina a próxima sync do sync-formadores (decisão 5 do ticket 03).

export interface FormadorDatas {
  formador: string | null;
  sessaoInicio: string | null;
  sessaoFim: string | null;
  fonte: "override" | "contrato" | "pendente";
}

interface ContratoTurma {
  formador: string | null;
  sessao_inicio: string | null;
  sessao_fim: string | null;
}

interface OverrideTurma {
  formador: string | null;
  sessao_inicio: string | null;
  sessao_fim: string | null;
}

export function mergeFormadorDatas(contrato: ContratoTurma | undefined, override: OverrideTurma | undefined): FormadorDatas {
  if (override && (override.formador || override.sessao_inicio)) {
    return { formador: override.formador ?? null, sessaoInicio: override.sessao_inicio ?? null, sessaoFim: override.sessao_fim ?? null, fonte: "override" };
  }
  if (contrato?.formador) {
    return { formador: contrato.formador, sessaoInicio: contrato.sessao_inicio, sessaoFim: contrato.sessao_fim, fonte: "contrato" };
  }
  return { formador: null, sessaoInicio: null, sessaoFim: null, fonte: "pendente" };
}

export function turmaKey(sigla: string, programa: string, turma: string): string {
  return `${sigla}\u0000${programa}\u0000${turma}`;
}
