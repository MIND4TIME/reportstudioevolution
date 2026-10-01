# 07 — Como se prova que o output é o mesmo

Type: grilling
Status: resolved

## Question

A Q2 fixou "mesmo conteúdo, liberdade no rendering". Isso só é uma restrição útil se houver forma
de a verificar — senão "o mesmo" discute-se a olho em cima de um PDF.

O inventário do output já fixa o que tem de bater: 9 tipos de página por esta ordem, média
aritmética por pergunta a 1 decimal em escala 1–5, contagem de submissões distintas por
`submission_id`, média-das-médias na tabela individual, e a normalização `(avg-1)/4` das barras
no PPTX.

Decidir:

1. **O que é o teste de equivalência**: os mesmos números (médias, contagens, ordem das perguntas)
   para um scope de referência, ou também a mesma paginação e as mesmas secções?
2. **Qual é o scope de referência** — que cliente/programa/período serve de caso-teste, e porquê
   esse.
3. **Os bugs entram na definição?** O `sort_order` não funciona hoje, e respostas vazias são
   descartadas em silêncio. "Mesmo output" significa reproduzir os bugs, ou corrigi-los conta como
   output diferente?
4. **PDF e PPTX**: comparam-se, ou basta bater o conteúdo do HTML antes do export?
5. Quem assina que está igual.

## Answer (grilling, 15 set 2026)

| | Decisão |
|---|---|
| **Q1** | **Equivalência de conteúdo e estrutura, não visual.** Mesmos números (médias a 1 decimal, contagens de submissões distintas por `submission_id`, ordem das perguntas) e a mesma sequência dos 9 tipos de página do inventário. Paridade pixel a pixel fica fora — contradiria a liberdade de rendering da Q2 do mapa. |
| **Q2** | **Scope de referência: ESTEVE — P365 — mai.26.** Verificado no dump local `ReportStudio/data.json` (32.265 linhas totais): 154 linhas do scope, turmas T2 (66) e T3 (88) — cumpre múltiplas turmas; 2 linhas com `value==''` — cumpre o caso de resposta vazia; perguntas de texto com respostas de 200-450 caracteres — cumpre paginação automática; secção "P365 EN" tem `sort order` 1–14 preenchido em `meta.json` — cumpre o caso de sort_order (mesmo estando quebrado no código, ver Q3); ESTEVE é um dos clientes com atribuição manual só existente na Sheet (io-map.md) — cumpre a ligação ao ticket `01`. Testados também MCT, CTCP, BLIP, ADIDAS: nenhum tem múltiplas turmas no mesmo programa/período — só ESTEVE junta os dois critérios fortes. Ressalva: o dump é um snapshot de 22 jun 2025 do pipeline legado, não os dados vivos de hoje — serve como proxy fiel de estrutura e comportamento, mas os identifiers corrompidos (`CTW CIO T7`/`T8`) só existem no Tally vivo e não aparecem aqui; testar esse caso específico exige uma leitura à parte da Sheet/Supabase viva. |
| **Q3** | **Reproduzir os bugs tal como estão.** O `sort_order` ineficaz (bug 1) e as respostas vazias descartadas em silêncio (bug 2) fazem parte do "mesmo output" para este teste — o sistema novo tem de replicá-los bit-a-bit no scope de referência. Corrigi-los é uma mudança de output avaliada só depois do cutover (já em "Not yet specified" do mapa). |
| **Q4** | **Só o HTML pré-export.** A comparação vive ao nível dos dados/estrutura que alimentam o `report.html` — não PDF nem PPTX. Pixel-diff ou parsing de OOXML seria caro, frágil, e voltaria a contradizer a liberdade de rendering. O PPTX é verificado à parte (não comparado) só para confirmar que aplica as suas próprias regras (normalização `(avg-1)/4`, limite de 18 barras). |
| **Q5** | **Gonçalo assina**, por comparação lado a lado no scope de referência (ESTEVE P365 mai.26), antes de qualquer decisão de cutover. Sem processo formal de aprovação. |
