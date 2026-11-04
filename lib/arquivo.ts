// Regra única do arquivo do seletor (report_archived_scopes) — usada pelo seletor (/api/report/scope)
// e pela lista de Arquivados (/api/report/archive), para as duas nunca divergirem.
//
// Campo null = "todos" nessa dimensão. Mas um arquivo largo (sem turma: cliente, +programa,
// +período) só apanha as turmas que já existiam quando se arquivou — primeira resposta antes do
// created_at. Uma turma nova de um cliente arquivado volta a aparecer nos ativos sozinha, em vez
// de ficar escondida sem ninguém dar por ela. Arquivar uma turma concreta vale sempre.

export interface EntradaArquivo {
  cliente: string;
  programa: string | null;
  periodo: string | null;
  turma: string | null;
  created_at: Date | string;
}

export interface TurmaArquivavel {
  sigla: string;
  programa: string;
  turma: string;
  periodo: string | null;
  /** Primeira submissão da turma (ISO); null = desconhecida, conta como antiga. */
  primeiraResposta: string | null;
}

export function cobre(a: EntradaArquivo, t: TurmaArquivavel): boolean {
  if (t.sigla !== a.cliente) return false;
  if (a.programa !== null && t.programa !== a.programa) return false;
  if (a.periodo !== null && t.periodo !== a.periodo) return false;
  if (a.turma !== null) return t.turma === a.turma;
  if (!t.primeiraResposta) return true;
  return new Date(t.primeiraResposta).getTime() <= new Date(a.created_at).getTime();
}
