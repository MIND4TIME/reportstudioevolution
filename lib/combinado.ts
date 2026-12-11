// Relatório combinado (ADR 0003): vários programas do mesmo cliente num só deck.
// URL: /relatorio/combinado?sigla=CTW&p=CIO:T8 set. 26&p=CIO:T9 set.26&p=DC&p=XMAN:T4 nov. 26
//   p=PROG:TURMA → essa turma desse programa (o nome da turma só é único dentro do programa).
//   p=PROG       → todas as turmas do programa (como o relatório individual sem turma=).
// A ordem dos blocos é a da 1.ª aparição de cada programa na URL. Puro — sem React nem DOM.

export interface BlocoCombinado {
  programa: string;
  /** Vazio = todas as turmas do programa. */
  turmas: string[];
}

/** Lê os p= (pela ordem). Um programa com "p=PROG" sozinho fica com todas as turmas, mesmo que
 * também venha com turmas qualificadas. */
export function lerBlocos(ps: string[]): BlocoCombinado[] {
  const ordem: string[] = [];
  const turmas = new Map<string, string[] | "todas">();
  for (const raw of ps) {
    const i = raw.indexOf(":");
    const programa = (i < 0 ? raw : raw.slice(0, i)).trim();
    const turma = i < 0 ? null : raw.slice(i + 1).trim();
    if (!programa) continue;
    if (!turmas.has(programa)) {
      ordem.push(programa);
      turmas.set(programa, []);
    }
    const atual = turmas.get(programa)!;
    if (!turma) turmas.set(programa, "todas");
    else if (atual !== "todas" && !atual.includes(turma)) atual.push(turma);
  }
  return ordem.map((programa) => {
    const t = turmas.get(programa)!;
    return { programa, turmas: t === "todas" ? [] : t };
  });
}

export function urlCombinado(sigla: string, blocos: BlocoCombinado[]): string {
  const qs = new URLSearchParams({ sigla });
  for (const b of blocos) {
    if (b.turmas.length === 0) qs.append("p", b.programa);
    else for (const t of b.turmas) qs.append("p", `${b.programa}:${t}`);
  }
  return `/relatorio/combinado?${qs.toString()}`;
}

/** Scope das edições da capa/fim gerais (report_edits): programa reservado + "PROG:TURMA" (ou
 * "PROG:*" = todas). O scopeKey ordena as turmas — o conjunto identifica, a ordem não. */
export const PROGRAMA_COMBINADO = "__combinado__";
export function turmasDoScopeCombinado(blocos: BlocoCombinado[]): string[] {
  return blocos.flatMap((b) => (b.turmas.length === 0 ? [`${b.programa}:*`] : b.turmas.map((t) => `${b.programa}:${t}`)));
}

/** Prefixo dos data-page-id do bloco i no DOM, e o inverso (para o chartOf do PPTX). */
export const prefixoBloco = (i: number) => `b${i}/`;
export function separarPrefixo(pageId: string): { bloco: number; pageId: string } | null {
  const m = pageId.match(/^b(\d+)\/([\s\S]*)$/);
  return m ? { bloco: Number(m[1]), pageId: m[2] } : null;
}
