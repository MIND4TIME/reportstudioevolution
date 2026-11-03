// Formadores: a SIGLA (DS) é o que se guarda na turma e o que se vê na app; o NOME completo
// (Dulce Silva) é o que vai para o cliente (banner "Trainers" do relatório). Lista gerida em
// Definições → Formadores (tabela report_formadores).

export interface Formador {
  sigla: string;
  nome: string | null;
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** "Dulce Silva", "Dulce Maria Silva" (Resource Guru) ou "ds" → "DS". Sem correspondência, devolve o valor tal como veio. */
export function paraSigla(valor: string, lista: Formador[]): string {
  const v = norm(valor);
  const porSigla = lista.find((f) => norm(f.sigla) === v);
  if (porSigla) return porSigla.sigla;
  const porNome = lista.find((f) => f.nome && norm(f.nome) === v);
  if (porNome) return porNome.sigla;
  // Primeiro + último nome iguais (o RG pode trazer nomes do meio).
  const p = v.split(" ");
  const porPontas = lista.filter((f) => {
    if (!f.nome) return false;
    const q = norm(f.nome).split(" ");
    return q.length > 1 && p.length > 1 && q[0] === p[0] && q[q.length - 1] === p[p.length - 1];
  });
  return porPontas.length === 1 ? porPontas[0].sigla : valor.trim();
}

/** Texto para o cliente: cada sigla trocada pelo nome completo ("DS / LS" → "Dulce Silva / Liliana …"). */
export function paraNomeCompleto(valor: string, lista: Formador[]): string {
  return valor.replace(/[^,/&+]+/g, (parte) => {
    const t = parte.trim();
    const f = lista.find((x) => norm(x.sigla) === norm(t));
    return f?.nome ? parte.replace(t, f.nome) : parte;
  });
}
