"use client";

// Definições do relatório — duas partes separadas:
//  • AVALIAÇÃO (geral): igual para todos os programas — que perguntas abertas aparecem, que
//    perguntas numéricas entram nos gráficos, rótulos/ordem.
//  • ASSESSMENT (por programa): título/subtítulo do banner, "só as escolhidas", omitir gráficos,
//    perguntas abertas, perguntas dos gráficos, rótulos/ordem.
// Num relatório concreto, uma pergunta escondida aqui pode ser mostrada como exceção.

import { useCallback, useEffect, useState } from "react";
import { BRAND } from "@/lib/brand";
import DefinicoesTabs from "@/components/DefinicoesTabs";
import Equivalencias from "@/components/Equivalencias";

interface Pergunta {
  tipo: "assessment" | "evaluation";
  question: string;
  numerica: boolean;
  respostas: number;
  curada: boolean;
  oculta: boolean;
  rotulo: string | null;
  ordem: number | null;
  forms?: { id: string; respostas: number }[]; // só na avaliação: em que formulários aparece
}

interface FormAvaliacao {
  id: string;
  nome: string;
  grupo: "padrao" | "excecao" | "historico";
  respostas: number;
  ultima: string | null;
}

interface ConfigPrograma {
  titulo: string | null;
  subtitulo: string | null;
  subtitle_en: string | null;
  idioma: "pt" | "en" | null;
  locked: boolean;
  skip_assessment_charts: boolean;
}

type Separador = "avaliacao" | "assessment" | "equivalencias" | "formadores" | "passwords";

const post = (body: object) =>
  fetch("/api/curadoria/relatorio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

const CONFIG_VAZIA: ConfigPrograma = { titulo: "", subtitulo: "", subtitle_en: "", idioma: null, locked: false, skip_assessment_charts: false };

export default function DefinicoesPage() {
  const [separador, setSeparador] = useState<Separador>("avaliacao");
  const [programas, setProgramas] = useState<string[]>([]);
  const [programa, setPrograma] = useState("");
  const [config, setConfig] = useState<ConfigPrograma>(CONFIG_VAZIA);
  const [soEscolhidasAval, setSoEscolhidasAval] = useState(true);
  const [perguntas, setPerguntas] = useState<Pergunta[]>([]);
  const [formsAval, setFormsAval] = useState<FormAvaliacao[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);

  // Âmbito das regras: avaliação = geral (programa null); assessment = o programa escolhido.
  const programaRegra = separador === "avaliacao" ? null : programa;

  const carregar = useCallback((sep: Separador, prog: string) => {
    const url = sep === "avaliacao" ? "/api/curadoria/relatorio?secao=avaliacao" : prog ? `/api/curadoria/relatorio?programa=${encodeURIComponent(prog)}` : null;
    if (!url) return;
    fetch(url)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) return setAviso(d.error);
        if (sep === "avaliacao") {
          setSoEscolhidasAval(d.config?.soEscolhidas ?? true);
          setFormsAval(d.forms ?? []);
        } else setConfig(d.config ?? CONFIG_VAZIA);
        setPerguntas(d.perguntas ?? []);
      });
  }, []);

  useEffect(() => {
    fetch("/api/curadoria/relatorio")
      .then((r) => r.json())
      .then((d) => setProgramas(d.programas ?? []));
    carregar("avaliacao", "");
  }, [carregar]);

  // /definicoes?sep=formadores — vindo da Curadoria, abre no separador certo.
  useEffect(() => {
    const sep = new URLSearchParams(window.location.search).get("sep");
    if (sep === "assessment" || sep === "equivalencias" || sep === "formadores" || sep === "passwords") mudarSeparador(sep);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function mudarSeparador(s: Separador) {
    setSeparador(s);
    setAviso(null);
    setPerguntas([]);
    if (s === "avaliacao" || s === "assessment") carregar(s, programa);
  }

  async function guardarConfigPrograma() {
    const r = await post({ acao: "config", programa, ...config });
    setAviso(r.error ?? "Programa guardado.");
  }

  async function guardarConfigAvaliacao(v: boolean) {
    setSoEscolhidasAval(v);
    const r = await post({ acao: "config-avaliacao", soEscolhidas: v });
    setAviso(r.error ?? "Regra da avaliação guardada (vale para todos os programas).");
  }

  async function toggleTexto(p: Pergunta) {
    const r = await post({ acao: "texto", programa: programaRegra, tipo: p.tipo, question: p.question, mostrar: !p.curada });
    if (r.error) return setAviso(r.error);
    setPerguntas((ps) => ps.map((x) => (x.question === p.question ? { ...x, curada: !x.curada } : x)));
  }

  async function toggleVisivel(p: Pergunta) {
    const r = await post({ acao: "visivel", programa: programaRegra, question: p.question, mostrar: p.oculta });
    if (r.error) return setAviso(r.error);
    setPerguntas((ps) => ps.map((x) => (x.question === p.question ? { ...x, oculta: !x.oculta } : x)));
  }

  async function guardarRotulo(p: Pergunta, label: string, ordem: string) {
    const n = ordem.trim() === "" ? null : Number(ordem);
    const r = await post({ acao: "rotulo", question: p.question, label, ordem: Number.isFinite(n) ? n : null });
    if (r.error) return setAviso(r.error);
    setPerguntas((ps) => ps.map((x) => (x.question === p.question ? { ...x, rotulo: label.trim() || null, ordem: n } : x)));
  }

  const abertas = perguntas.filter((p) => !p.numerica);
  const numericas = perguntas.filter((p) => p.numerica);
  const soEscolhidas = separador === "avaliacao" ? soEscolhidasAval : config.locked;
  const input = "w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm";
  const mostrarListas = separador === "avaliacao" || Boolean(programa);

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-5xl mx-auto space-y-5">
        <header className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: BRAND.teal }}>Definições do relatório</h1>
            <p className="text-sm text-gray-500">
              Que perguntas passam para o report. Num relatório concreto, qualquer pergunta escondida aqui pode ser mostrada como exceção.
            </p>
          </div>
        </header>

        <div className="flex gap-2">
          <DefinicoesTabs ativo={separador} onEscolher={mudarSeparador} />
          {aviso && <span className="self-center text-xs ml-2" style={{ color: BRAND.teal }}>{aviso}</span>}
        </div>

        {separador === "passwords" ? (
          <Passwords />
        ) : separador === "equivalencias" ? (
          <Equivalencias onAviso={setAviso} />
        ) : separador === "formadores" ? (
          <ListaFormadores onAviso={setAviso} />
        ) : separador === "avaliacao" ? (
          <section className="bg-white rounded-xl shadow-sm p-4 space-y-2">
            <p className="text-sm text-gray-600">
              A avaliação da formação é a mesma em todos os programas. O que se decide aqui vale para os relatórios de <b>todos</b> os programas.
            </p>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={soEscolhidasAval} onChange={(e) => guardarConfigAvaliacao(e.target.checked)} />
              Só mostrar as perguntas abertas escolhidas em baixo (sem isto, aparecem todas)
            </label>
          </section>
        ) : (
          <>
            <section className="bg-white rounded-xl shadow-sm p-4 flex items-center gap-3">
              <span className="text-sm text-gray-600">Programa</span>
              <select
                value={programa}
                onChange={(e) => {
                  setPrograma(e.target.value);
                  setAviso(null);
                  setPerguntas([]);
                  carregar("assessment", e.target.value);
                }}
                className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
              >
                <option value="">— escolher —</option>
                {programas.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </section>
            {programa && (
              <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>Banner e regras de {programa}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs text-gray-500">
                    Título
                    <input className={input} value={config.titulo ?? ""} onChange={(e) => setConfig({ ...config, titulo: e.target.value })} placeholder={programa} />
                  </label>
                  <label className="text-xs text-gray-500">
                    Subtítulo
                    <input className={input} value={config.subtitulo ?? ""} onChange={(e) => setConfig({ ...config, subtitulo: e.target.value })} />
                  </label>
                  <label className="text-xs text-gray-500">
                    Subtítulo em inglês (relatório em EN)
                    <input className={input} value={config.subtitle_en ?? ""} onChange={(e) => setConfig({ ...config, subtitle_en: e.target.value })} />
                  </label>
                  <label className="text-xs text-gray-500">
                    Idioma do relatório (cada relatório pode mudar)
                    <select className={input} value={config.idioma ?? ""} onChange={(e) => setConfig({ ...config, idioma: (e.target.value || null) as ConfigPrograma["idioma"] })}>
                      <option value="">Automático (cabeçalhos em PT)</option>
                      <option value="pt">Português</option>
                      <option value="en">English</option>
                    </select>
                  </label>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" checked={config.locked} onChange={(e) => setConfig({ ...config, locked: e.target.checked })} />
                  Assessment: só mostrar as perguntas abertas escolhidas em baixo (sem isto, aparecem todas)
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" checked={config.skip_assessment_charts} onChange={(e) => setConfig({ ...config, skip_assessment_charts: e.target.checked })} />
                  Omitir os gráficos de assessment
                </label>
                <button onClick={guardarConfigPrograma} className="px-3 py-1.5 rounded-lg text-white text-sm font-medium" style={{ background: BRAND.teal }}>
                  Guardar
                </button>
              </section>
            )}
          </>
        )}

        {separador === "avaliacao" &&
          (
            [
              ["padrao", "Formulários padrão", true],
              ["excecao", "Exceções e outras versões", false],
              ["historico", "Histórico importado (antes de set.26: migração e Google Sheets)", false],
            ] as const
          ).map(([grupo, titulo, aberto]) => {
            const fs = formsAval.filter((f) => f.grupo === grupo);
            if (fs.length === 0) return null;
            return (
              <section key={grupo} className="space-y-2">
                <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>{titulo}</h2>
                {fs.map((f) => (
                  <BlocoForm
                    key={f.id}
                    form={f}
                    aberto={aberto}
                    perguntas={perguntas.filter((p) => p.forms?.some((x) => x.id === f.id))}
                    soEscolhidas={soEscolhidasAval}
                    onTexto={toggleTexto}
                    onVisivel={toggleVisivel}
                    onRotulo={guardarRotulo}
                  />
                ))}
              </section>
            );
          })}

        {mostrarListas && separador === "assessment" && (
          <>
            <section className="bg-white rounded-xl shadow-sm p-4 space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>
                Perguntas abertas — assessment de {programa}
              </h2>
              <p className="text-xs text-gray-500">
                Marcadas = aparecem no relatório{soEscolhidas ? "" : " (só conta quando “só as escolhidas” está ligado)"}.
              </p>
              {abertas.length === 0 && <p className="text-xs text-gray-400">Sem perguntas abertas nos dados.</p>}
              <ul className="divide-y divide-gray-100">
                {abertas.map((p) => (
                  <li key={p.question} className="flex items-start gap-3 py-2">
                    <input type="checkbox" className="mt-1" checked={p.curada} onChange={() => toggleTexto(p)} />
                    <div className="min-w-0">
                      <div className="text-sm text-gray-800">{p.question}</div>
                      <div className="text-xs text-gray-400">{p.respostas} respostas</div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-white rounded-xl shadow-sm p-4 space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>
                Perguntas dos gráficos — assessment de {programa}
              </h2>
              <p className="text-xs text-gray-500">Desmarcar “No gráfico” tira a pergunta dos gráficos. Rótulo curto e ordem gravam ao sair do campo.</p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-400 uppercase tracking-wide">
                    <th className="py-1 pr-2 w-20">No gráfico</th>
                    <th className="py-1 pr-3">Pergunta</th>
                    <th className="py-1 pr-3 w-48">Rótulo</th>
                    <th className="py-1 w-20">Ordem</th>
                  </tr>
                </thead>
                <tbody>
                  {numericas.map((p) => (
                    <LinhaRotulo key={p.question} p={p} onGuardar={guardarRotulo} onVisivel={toggleVisivel} />
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

/** Um formulário de avaliação: as suas perguntas e o que aparece no report. Uma pergunta que exista
 * em vários formulários tem o mesmo estado em todos (a regra é por pergunta). */
function BlocoForm(props: {
  form: FormAvaliacao;
  aberto: boolean;
  perguntas: Pergunta[];
  soEscolhidas: boolean;
  onTexto: (p: Pergunta) => void;
  onVisivel: (p: Pergunta) => void;
  onRotulo: (p: Pergunta, label: string, ordem: string) => void;
}) {
  const { form, perguntas } = props;
  const abertas = perguntas.filter((p) => !p.numerica);
  const numericas = perguntas.filter((p) => p.numerica);
  const abertasVisiveis = props.soEscolhidas ? abertas.filter((p) => p.curada).length : abertas.length;
  const numericasVisiveis = numericas.filter((p) => !p.oculta).length;
  return (
    <details open={props.aberto} className="bg-white rounded-xl shadow-sm">
      <summary className="cursor-pointer px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
        <span className="text-sm font-semibold text-gray-800">{form.nome}</span>
        <span className="text-xs text-gray-500">
          {form.respostas} respostas{form.ultima ? ` · última ${new Date(form.ultima).toLocaleDateString("pt-PT", { timeZone: "Europe/Lisbon" })}` : ""} ·{" "}
          <b>no report:</b> {numericasVisiveis}/{numericas.length} nos gráficos · {abertasVisiveis}/{abertas.length} abertas
        </span>
      </summary>
      <div className="px-4 pb-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-400 uppercase tracking-wide">
              <th className="py-1 pr-2 w-24">No report</th>
              <th className="py-1 pr-3">Pergunta</th>
              <th className="py-1 pr-3 w-44">Rótulo (gráfico)</th>
              <th className="py-1 w-16">Ordem</th>
            </tr>
          </thead>
          <tbody>
            {numericas.map((p) => (
              <LinhaRotulo key={"n" + p.question} p={p} onGuardar={props.onRotulo} onVisivel={props.onVisivel} />
            ))}
            {abertas.map((p) => (
              <tr key={"a" + p.question} className={`border-t border-gray-100 align-top ${props.soEscolhidas && !p.curada ? "opacity-50" : ""}`}>
                <td className="py-1.5 pr-2">
                  <input type="checkbox" checked={p.curada} onChange={() => props.onTexto(p)} title={props.soEscolhidas ? "" : "Com “só as escolhidas” desligado aparecem todas"} />
                </td>
                <td className="py-1.5 pr-3 text-gray-700" colSpan={3}>
                  {p.question}
                  <span className="text-xs text-gray-400"> · aberta · {p.respostas} respostas</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function LinhaRotulo({
  p,
  onGuardar,
  onVisivel,
}: {
  p: Pergunta;
  onGuardar: (p: Pergunta, label: string, ordem: string) => void;
  onVisivel: (p: Pergunta) => void;
}) {
  const [label, setLabel] = useState(p.rotulo ?? "");
  const [ordem, setOrdem] = useState(p.ordem?.toString() ?? "");
  const guardar = () => {
    if (label !== (p.rotulo ?? "") || ordem !== (p.ordem?.toString() ?? "")) onGuardar(p, label, ordem);
  };
  return (
    <tr className={`border-t border-gray-100 align-top ${p.oculta ? "opacity-50" : ""}`}>
      <td className="py-1.5 pr-2">
        <input type="checkbox" checked={!p.oculta} onChange={() => onVisivel(p)} />
      </td>
      <td className="py-1.5 pr-3 text-gray-700">
        {p.question}
        <span className="text-xs text-gray-400"> · {p.respostas} respostas</span>
      </td>
      <td className="py-1.5 pr-3">
        <input value={label} onChange={(e) => setLabel(e.target.value)} onBlur={guardar} className="w-full px-2 py-1 border border-gray-200 rounded text-sm" placeholder="(texto inteiro)" />
      </td>
      <td className="py-1.5">
        <input value={ordem} onChange={(e) => setOrdem(e.target.value)} onBlur={guardar} inputMode="numeric" className="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
      </td>
    </tr>
  );
}

/** Formadores: sigla (o que se vê na app e se guarda na turma) + nome completo (o que vai para o cliente). */
function ListaFormadores({ onAviso }: { onAviso: (s: string | null) => void }) {
  const [lista, setLista] = useState<{ sigla: string; nome: string | null }[] | null>(null);
  const [sigla, setSigla] = useState("");
  const [nome, setNome] = useState("");

  const carregar = useCallback(() => {
    fetch("/api/formadores")
      .then((r) => r.json())
      .then((d) => (d.error ? onAviso(d.error) : setLista(d.formadores)));
  }, [onAviso]);
  useEffect(carregar, [carregar]);

  async function guardar(s: string, n: string) {
    const r = await post({ acao: "formador-guardar", sigla: s, nome: n });
    if (r.error) return onAviso(r.error);
    onAviso(`${s.toUpperCase()} guardado.`);
    carregar();
  }

  async function remover(s: string) {
    const r = await post({ acao: "formador-del", sigla: s });
    if (r.error) return onAviso(r.error);
    onAviso(`${s} removido da lista (as turmas que já o têm não mudam).`);
    carregar();
  }

  const input = "px-2 py-1.5 border border-gray-200 rounded-lg text-sm";
  return (
    <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
      <p className="text-sm text-gray-600">
        A <b>sigla</b> é o que aparece na app (Curadoria, seletor). O <b>nome completo</b> é o que aparece no relatório que vai para o cliente (banner
        &ldquo;Trainers&rdquo;).
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!sigla.trim()) return;
          guardar(sigla.trim(), nome.trim());
          setSigla("");
          setNome("");
        }}
        className="flex gap-2 flex-wrap"
      >
        <input value={sigla} onChange={(e) => setSigla(e.target.value)} placeholder="Sigla (ex.: DS)" className={`${input} w-32`} />
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome completo (ex.: Dulce Silva)" className={`${input} w-72`} />
        <button type="submit" disabled={!sigla.trim()} className="px-3 py-1.5 rounded-lg text-white text-sm font-medium disabled:opacity-40" style={{ background: BRAND.teal }}>
          Acrescentar
        </button>
      </form>
      {!lista && <p className="text-xs text-gray-400">A carregar…</p>}
      {lista && lista.length === 0 && <p className="text-xs text-gray-400">Lista vazia.</p>}
      {lista && lista.length > 0 && (
        <table className="text-sm max-w-xl w-full">
          <thead>
            <tr className="text-left text-xs text-gray-400 uppercase tracking-wide">
              <th className="py-1 pr-3 w-24">Sigla</th>
              <th className="py-1 pr-3">Nome completo (relatório)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lista.map((f) => (
              <LinhaFormador key={f.sigla} f={f} onGuardar={guardar} onRemover={remover} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function LinhaFormador({
  f,
  onGuardar,
  onRemover,
}: {
  f: { sigla: string; nome: string | null };
  onGuardar: (sigla: string, nome: string) => void;
  onRemover: (sigla: string) => void;
}) {
  const [nome, setNome] = useState(f.nome ?? "");
  return (
    <tr className="border-t border-gray-100">
      <td className="py-1.5 pr-3 font-medium text-gray-700">{f.sigla}</td>
      <td className="py-1.5 pr-3">
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          onBlur={() => nome.trim() !== (f.nome ?? "") && onGuardar(f.sigla, nome)}
          placeholder="falta o nome — no relatório aparece a sigla"
          className="w-full px-2 py-1 border border-gray-200 rounded text-sm"
        />
      </td>
      <td className="py-1.5 text-right">
        <button onClick={() => onRemover(f.sigla)} className="text-xs text-gray-400 hover:text-red-600">
          remover
        </button>
      </td>
    </tr>
  );
}

/** Definições → Passwords: muda a password de entrada na app e a das Definições. */
function Passwords() {
  const [mudadas, setMudadas] = useState<{ porta: string; updatedAt: string }[]>([]);
  const carregarMudadas = () =>
    fetch("/api/definicoes/passwords")
      .then((r) => r.json())
      .then((d) => setMudadas(d.mudadas ?? []))
      .catch(() => {});
  useEffect(() => {
    carregarMudadas();
  }, []);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <MudarPassword
        porta="app"
        titulo="Entrada na app"
        texto="A password que toda a gente usa para ver os relatórios. Ao mudar, quem já tinha entrado tem de voltar a pôr a password."
        mudadaEm={mudadas.find((m) => m.porta === "app")?.updatedAt}
        onMudada={carregarMudadas}
      />
      <MudarPassword
        porta="definicoes"
        titulo="Definições e Curadoria"
        texto="A password que protege as Definições (incluindo a Curadoria). Ao mudar, quem já tinha entrado aqui tem de voltar a pôr a password."
        mudadaEm={mudadas.find((m) => m.porta === "definicoes")?.updatedAt}
        onMudada={carregarMudadas}
      />
    </div>
  );
}

function MudarPassword({ porta, titulo, texto, mudadaEm, onMudada }: { porta: "app" | "definicoes"; titulo: string; texto: string; mudadaEm?: string; onMudada: () => void }) {
  const [nova, setNova] = useState("");
  const [repetir, setRepetir] = useState("");
  const [estado, setEstado] = useState<{ ok: boolean; msg: string } | null>(null);
  const [aGuardar, setAGuardar] = useState(false);
  const problema = !nova ? null : nova.length < 8 ? "Pelo menos 8 caracteres." : repetir && repetir !== nova ? "As duas não são iguais." : null;
  const pronta = nova.length >= 8 && repetir === nova;

  async function guardar() {
    setAGuardar(true);
    setEstado(null);
    try {
      const r = await fetch("/api/definicoes/passwords", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ porta, nova }) });
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      setNova("");
      setRepetir("");
      setEstado({ ok: true, msg: "Password mudada. Esta sessão continua aberta." });
      onMudada();
    } catch (e) {
      setEstado({ ok: false, msg: (e as Error).message });
    } finally {
      setAGuardar(false);
    }
  }

  return (
    <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
      <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: BRAND.teal }}>
        {titulo}
      </h2>
      <p className="text-xs text-gray-500">{texto}</p>
      <p className="text-xs text-gray-400">{mudadaEm ? `Mudada pela última vez a ${new Date(mudadaEm).toLocaleDateString("pt-PT")}.` : "Ainda é a password inicial."}</p>
      <input type="password" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Password nova" className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
      <input type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} placeholder="Repetir a password nova" className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
      {problema && <p className="text-xs text-red-500">{problema}</p>}
      {estado && <p className={`text-xs ${estado.ok ? "" : "text-red-500"}`} style={estado.ok ? { color: BRAND.teal } : undefined}>{estado.msg}</p>}
      <button onClick={guardar} disabled={!pronta || aGuardar} className="px-3 py-1.5 rounded-lg text-white text-sm font-medium disabled:opacity-40" style={{ background: BRAND.teal }}>
        {aGuardar ? "A guardar…" : "Mudar password"}
      </button>
    </section>
  );
}
