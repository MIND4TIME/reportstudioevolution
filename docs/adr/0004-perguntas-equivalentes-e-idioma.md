---
status: accepted
---

# Perguntas equivalentes (PT/EN) e idioma do relatório

Pedido de 11 dez 2026. O relatório agrupava as médias pelo texto cru da pergunta: o rótulo
(`report_question_labels`) só mudava o que se mostrava. CTW CIO T8 set.26 (form EN) + T9 set.26
(form PT) dava 8 barras no Global em vez de 4, duas colunas por métrica na tabela individual e
dois blocos por pergunta aberta.

**Decisão: tabelas novas, não uma extensão dos rótulos.**
- `report_metricas` — a métrica: `chave` (ex.: `trainer`), tipo, rótulo curto PT/EN, texto
  completo PT/EN, ordem.
- `report_question_equivalences` — texto da pergunta → `chave` + idioma do texto (pt/en). Um texto
  pertence a uma só métrica; comparação normalizada (`curadoriaKey`), como os rótulos.

Porquê não uma coluna em `report_question_labels`: os rótulos são um por texto e num só idioma;
uma métrica junta N textos e precisa de rótulo e título nos dois idiomas. Pôr isso nos rótulos
obrigava a repetir o rótulo EN em cada texto PT e vice-versa. Os rótulos por texto continuam a
valer para tudo o que não é métrica (e servem de reserva quando a métrica não tem rótulo).

Geral, como os rótulos: vale para todos os programas. Gerido em Definições → Equivalências PT/EN.

**Quando se juntam.** Só quando um relatório tem respostas a ≥2 textos da mesma métrica. Com um só
texto nada muda — a pergunta, o rótulo, a ordem das colunas e as edições gravadas ficam iguais.
Assim, ligar uma equivalência nunca altera relatórios que só têm uma versão do formulário.

**Como se juntam** (`lib/equivalencias.ts`, aplicado em `/api/report/data` antes de qualquer
cálculo): as linhas passam a ter a pergunta `≡chave`. Daí em diante tudo é igual ao que já
existia: médias por pergunta (= média de todos os valores, n somado — não média das médias),
contagem de respostas, tabela individual (uma coluna), perguntas abertas (um bloco), gráficos
Global e por turma, nas duas secções. `≡chave` é estável (não depende do idioma), por isso as
edições (rótulos, cores, perguntas excluídas, páginas apagadas) sobrevivem a mudar o idioma.
Escondida (Definições) só se todos os textos por trás estiverem escondidos; pergunta aberta
escolhida se algum texto estiver escolhido. Ordem: a da métrica, senão a menor dos textos.

**Idioma do relatório.** PT/EN por relatório (gravado em `report_edits.edits.idioma`) e, por
defeito, por programa (`report_program_config.idioma`, Definições → Assessment). Sem nenhum dos
dois = automático: textos fixos em PT (como sempre foi) e as métricas juntadas no idioma da
maioria das respostas juntadas. Em EN: cabeçalhos (EVALUATION, NUMBER OF RESPONSES, Individual
Evaluations, Participant, Average, Class average, SUMMARY, Time Scope, meses), subtítulo do banner
= `subtitle_en`, rótulos/títulos das métricas em EN — incluindo textos PT não juntados que tenham
equivalência. As respostas dos formandos nunca se traduzem. O relatório combinado: cada bloco
tem o idioma do seu programa; a capa/fim gerais saem em EN só se todos os blocos estiverem em EN.

**Consequência conhecida.** Nos relatórios que passam a juntar (a 11 dez: CTW CIO set.26,
ESTEVE P365 com T1 out.25 + outras turmas, CMP_GP P365 T1 + T2–T5) as edições antigas feitas
sobre os textos separados (rótulo/cor de uma barra, página de uma pergunta aberta) deixam de se
aplicar à pergunta juntada — refazem-se uma vez.
