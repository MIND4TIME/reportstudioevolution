# 06 — O que resta a correr do legado

Type: task
Status: resolved

## Question

Para não afetar a produção é preciso saber, com precisão, o que **é** a produção. O produtor do
`data.json` é um Apps Script que vive no Google e não está no disco.

Já se sabe (registo de set/2026, a confirmar): Tally → Google Sheet (tab `Pivoted`) → Apps Script
diário às **06:20 UTC** → `data.json` no repo `MIND4TIME/ReportStudio` → GitHub Pages. O Apps
Script só **lê** as sheets, nunca escreve. O `sync-sheets` da `m4t-op` lê as mesmas sheets às 06:30.

Confirmar:

1. O trigger do Apps Script está ativo hoje? O `data.json` do repo remoto tem data recente?
   (O snapshot local é de 22 jun — usar o repo remoto via `gh`.)
2. O GitHub Pages ainda é aberto, e por quem — ou já toda a gente usa a página da `m4t-op`?
3. O Apps Script lê exatamente as sheets que estão em `survey_forms.response_sheet_id`, ou o
   conjunto divergiu? (cruza com o `02`)
4. Há mais alguma coisa a escrever nessas sheets além do Tally e das mãos do Gonçalo?
5. **Que fluxos partem se alguém mexer** em cada peça — a lista do que está congelado até haver
   cutover.

HITL: só o Gonçalo vê o projeto Apps Script e o histórico das sheets.
Herdado do mapa anterior (`05 — O que resta a correr do legado`), agora com propósito duplo:
saber o que não se pode tocar.

## Achado (AFK, via `gh api` ao repo remoto `MIND4TIME/ReportStudio`, 15 set 2026)

**Q1 — trigger ativo.** Sim. `pushed_at` do repo: hoje 06:22:12 UTC; build do Pages para esse commit
concluído às 06:22:52 UTC. 200 commits a `data.json` desde 25 set 2025, quase todos num horário
diário estável — **06:20–06:23 UTC** entre abril e outubro, **07:20–07:22 UTC** entre novembro e
fevereiro. O salto de uma hora cai exatamente na mudança de hora de verão/inverno em Portugal, o
que é a assinatura de um trigger horário do Apps Script configurado em hora local (`Europe/Lisbon`)
— reforça que é o mesmo trigger diário a correr, não dois triggers distintos por engano.

Duas anomalias que só o projeto Apps Script explica (ver checklist abaixo):

- **Rajadas fora do horário diário.** Vários dias têm commits extra a horas dispersas — 14 set:
  06:22, 08:42, 08:43, 09:44, 09:45, 09:53, 15:49 (7 commits num só dia); 22 jul: 6 commits entre
  06:22 e 15:18. Isto não bate com "um trigger diário às 06:20" — ou há mais triggers configurados,
  ou alguém corre o script à mão.
- **Buraco de ~5 semanas sem nenhum commit**: de 31 jul 06:21 UTC a 8 set 14:03 UTC, zero commits a
  `data.json`. Pode ser pausa de verão sem sessões novas (plausível, ago é mês parado em
  formação/consultoria) ou o trigger esteve avariado/desligado um mês sem ninguém dar por isso —
  o mesmo padrão de silêncio que o mapa já assinala para o webhook (5 dias), só que maior.

**Q2 — GitHub Pages ainda é usado.** Provavelmente não diretamente. `traffic/views` (14d, 1–14 set):
**0 views, 0 uniques**, todos os dias a zero. Ao mesmo tempo `traffic/clones` no mesmo período:
**176 clones, 94 uniques**, a crescer (45 num só dia, 14 set). Isto é `git clone`/`fetch` ao repo,
não visitas à página — pode ser o próprio GitHub Pages a fazer checkout do repo a cada build (um
por cada commit a `data.json`, o que bateria com o pico de 14 set) e não uma pessoa a abrir o link.
`m4t-op` (verificado no checkout local) não tem nenhuma referência a `ReportStudio`,
`mind4time.github.io` nem clona o repo — lê as sheets diretamente e em paralelo, como o ticket já
assumia. Ou seja, nada no código aponta para quem/o que gera os 176 clones.

**Q3 — sheets lidas.** Não verificável sem o `02` (inventário `survey_forms.response_sheet_id`
ainda por correr no Supabase) nem sem ver a configuração do Apps Script. Fica bloqueado nessa peça.

**Q4 e Q5.** Não verificável remotamente — exige ver o projeto Apps Script e o histórico de edição
das sheets, que só o Gonçalo tem.

## Falta confirmar — só o Gonçalo, no projeto Apps Script e nas Sheets

1. **Triggers configurados**: no editor do Apps Script → Triggers (relógio, barra lateral) — quantos
   triggers existem, a que horas/frequência cada um, e se algum é `onEdit`/`onChange` (explicaria as
   rajadas de commits fora das 06:20/07:20 — ex.: 14 set 08:42–15:49, sete commits num dia).
2. **O buraco de 31 jul a 8 set**: no histórico de execuções do Apps Script ("Execuções" no editor) —
   há erros registados nesse mês, ou simplesmente não houve dados novos para escrever (sem sessões
   em agosto)?
3. **Quem mais escreve nas sheets** ligadas ao `Pivoted` — além das submissões do Tally e das tuas
   correções manuais, algum outro script ou pessoa edita estas sheets?
4. **Partilha/acesso** às sheets — quem mais tem permissão de edição, para saber que fluxos quebram
   se se mudar dono ou permissões.
5. **Os 176 clones do repo `ReportStudio` em 14 dias** (vs. 0 views do Pages) — sabes o que clona o
   repo? Confirma se ninguém ainda usa o link direto do GitHub Pages, ou se já é 100% `m4t-op`.
6. **As sheets que o Apps Script lê hoje** batem com as de `survey_forms.response_sheet_id` (cruzar
   depois de `02` sair do Supabase), ou o conjunto já divergiu?

## Fecho (decisão do Gonçalo, 15 set 2026)

O destino já está fixado (mapa → Not yet specified → O cutover, e `08`): Apps Script, Sheets e
GitHub Pages **desaparecem todos** no cutover. Dado isso, não vale a pena aprofundar a checklist
acima — fecha-se com o que o achado AFK já deu: trigger diário confirmado ativo (06:20 UTC
verão / 07:20 UTC inverno), GitHub Pages com 0 visitas reais em 14 dias.

**Risco aceite, não investigado:** os 6 pontos da checklist (triggers extra, o buraco de 5 semanas,
quem mais escreve nas sheets, acessos, os 176 clones, se as sheets lidas batem com
`survey_forms.response_sheet_id`) ficam por confirmar. Enquanto a produção atual continuar a correr
(antes do cutover), ninguém deste esforço mexe nas Sheets nem no Apps Script — a restrição dura do
mapa cobre isto por política, não por este ticket ter confirmado os detalhes. Se o `05` ou o `08`
precisarem mesmo de tocar perto das Sheets antes do cutover, reabrir esta investigação nessa altura.
