# 08 — Ingestão sem Sheets

Type: grilling
Status: resolved

## Question

O Gonçalo fixou (15 set 2026): a arquitetura do repo novo **não pode depender de Google Sheets**,
nem para respostas nem para o registo de forms novos. Hoje, quando o Tally cria um form novo, o
webhook regista-o em `survey_forms` mas `response_sheet_id` fica nulo até alguém colar o link à
mão — 12 dos 24 forms estão nesse estado agora (`02`). É esse tipo de trabalho, "um form novo =
um trabalho novo", que deixa de existir.

Isto não é o mesmo que o `04` resolveu. O `04` decidiu de onde o repo novo **lê** enquanto os dois
sistemas coexistem — via contrato de views contra `iisvudxjyuciuytlfiva`, que continua alimentada
pelas Sheets por baixo (restrição dura, intocada). Este ticket decide como o repo novo **ingere**
como peça própria, sem depender de Sheet nenhuma, mesmo que a produção atual continue a usá-las.

Decidir:

1. **Caminho de ingestão**: Tally → webhook → base do repo novo, direto, sem Sheet no meio. Isto
   substitui o papel que o `sync-sheets` tem hoje, mas só para o sistema novo — não mexe no
   `sync-sheets` da `m4t-op` (restrição dura).
2. **Auto-registo de forms novos**: quando o Tally cria um form, o repo novo tem de o reconhecer e
   começar a aceitar respostas sem nenhum passo manual — nem colar um link de Sheet, nem confirmar
   nada. Que sinal existe para isto (webhook de criação de form? poll periódico ao Tally REST?).
3. **Robustez do webhook sem a rede de segurança da Sheet.** O histórico mostra um webhook 5 dias
   sem entregar sem ninguém dar por isso (`sync-formadores` já desconfia disto e lê o Tally ao vivo
   por causa exatamente deste caso). Sem Sheet como cópia de recurso, o que substitui essa rede —
   reprocessamento automático, pull de fallback via Tally REST API, alerta ativo (liga-se à
   Observabilidade, ainda fog)?
4. **Onde vive a correção pontual que hoje só existe na Sheet.** O `01` decidiu "corrigir na
   origem" para o identifier — mas ~2 146 linhas chegam do Tally sem cliente nenhum e 955 de
   clientes que o Tally não conhece (io-map §11); é gente a escrever isso à mão numa Sheet hoje.
   Sem Sheet, essa correção pontual acontece onde? Um ecrã de curadoria no repo novo, uma fila de
   "por resolver" que o Gonçalo trata direto na app (liga-se à decisão `03`, mesma filosofia de
   "nunca esconde, marca por resolver")?
5. **Convivência com o `04` enquanto não há cutover.** O repo novo passa a ter duas fontes ao mesmo
   tempo — o contrato de leitura do `04` (histórico + o que a produção atual continuar a gerar) e a
   ingestão direta deste ticket (a partir de quando?). Como não se duplicam respostas nem se perdem
   no meio.

## Answer

Grilling com o Gonçalo, 15 set 2026. Facto novo que reformulou a pergunta: fui à
[documentação do Tally](https://tally.so/help/webhooks) e não há webhook a nível de workspace nem
API para o criar por programa — só "Publish → Integrations → Connect to Webhooks", à mão, por
form. Um caminho 100% webhook não elimina o "form novo = trabalho novo"; só muda onde o trabalho
acontece. O Tally também já tem
[retry embutido](https://tally.so/help/webhooks#request-failure-and-retries) (5min → 30min → 1h →
6h → 1 dia, depois email ao dono do form) — o que levanta a dúvida sobre o que realmente aconteceu
nos 5 dias de silêncio do webhook atual (não investigado aqui; nota para o `06` se algum dia isso
for relevante).

1. **Mecanismo: pull agendado, com cron jobs**, à API REST do Tally (`/forms`,
   `/forms/{id}/submissions`) — não webhook. Mesmo espírito do `sync-formadores` que já existe e
   que o próprio código prefere ao webhook. Um pull lista os forms sozinho: **resolve ao mesmo
   tempo a auto-descoberta (2) e a robustez (3)** sem precisar de nenhum mecanismo extra — cada
   corrida vê o estado atual, não depende de uma entrega anterior ter chegado.
2. **Escopo: traz tudo, sem exclusão de workspace.** Ao contrário do `/api/tally-forms` de hoje
   (que exclui `archive`), o pull do repo novo não filtra por workspace à partida — confia no
   alerta (ponto 3) para sinalizar desvios do padrão, em vez de numa lista de exclusões que
   ninguém revisita e que pode esconder um caso legítimo em silêncio.
3. **Alerta ativo quando o pull falha, sim.** É o padrão que já falhou duas vezes sem ninguém dar
   por isso (webhook 5 dias, Apps Script legado ~5 semanas — `06`). O mecanismo concreto (email,
   Slack, dashboard) fica para o ticket de Observabilidade (ainda fog) — aqui só se fixa que este
   pipeline não pode falhar em silêncio.
4. **Correção pontual: um ecrã de curadoria no repo novo**, a mesma fila "por resolver" que o `01`
   (identifier) e o `03` (formador/datas) já desenharam — um só mecanismo de pendências, não três
   sistemas de "por resolver" a divergir entre si.
5. **Convivência com o `04`: pronto mas desligado.** O pull corre em ambiente de teste desde já,
   mas só começa a gravar "a sério" no repo novo depois de o `05` (migração do histórico) fechar a
   regra de deduplicação — ligar antes disso arrisca a mesma resposta aparecer duas vezes (uma via
   `04`, outra via este pull) sem forma de saber qual é a definitiva.
6. **Cadência: diária**, mesma janela que o `sync-formadores`/`sync-sheets` de hoje (~06h). O
   relatório é gerado a pedido, não em tempo real — não há ganho em correr com mais frequência, só
   mais ruído nos logs.
