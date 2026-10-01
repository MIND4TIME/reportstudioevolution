# 05 — Migração do histórico

Type: grilling
Status: resolved

## Question

A Q3 decidiu que o histórico migra todo. São ~32k linhas, e a parte que interessa é a que **não se
consegue refazer**: a atribuição cliente/programa/turma que foi escrita à mão na Google Sheet para
respostas que o Tally devolve sem cliente (ESTEVE, MCT, CTCP, BLIP, ADIDAS, entre outras).

Decidir:

1. **Qual é a fonte da migração**: o `survey_responses` do Supabase (que já é espelho da Sheet),
   a Sheet diretamente, ou o `data.json` de 23 MB do repo legado? Os três divergem — o `data.json`
   é de 22 jun, o Supabase é de ontem, a Sheet é a origem dos dois.
2. **Uma vez ou continuado?** Enquanto não houver cutover, a produção continua a escrever. O
   sistema novo re-importa periodicamente ou congela o histórico num ponto e só acumula do novo?
3. **Como se verifica que não se perdeu nada** — contagem por cliente/programa/turma antes e
   depois, ou comparação linha a linha?
4. **As ~104 linhas `legacy-N`** (respondent_id sintético, `form_id` e `submitted_at` nulos) que o
   `reconcile-legacy` ainda não reconciliou: entram como estão, ficam de fora, ou resolvem-se antes?
5. **Onde fica registado** que uma atribuição foi humana e não automática — para que uma
   re-importação futura não a atropele.
6. **Regra de deduplicação contra o `08`.** O `08` decidiu ficar "pronto mas desligado" até este
   ticket fechar — o pull direto ao Tally e a leitura via `04` da produção atual vão coexistir, e é
   preciso saber como a mesma resposta não conta duas vezes quando ambos estiverem ligados.

## Answer

Grilling com o Gonçalo, 15 set 2026. Dois factos verificados antes de perguntar:

- **O `data.json` legado tem 32 265 linhas** (confirma o "~32k" do mapa com exatidão) mas, no
  **mesmo período** (até 19 jun 2026), o Supabase só tem **26 782** — um buraco de **~5 483 linhas**
  que o legado tem e o Supabase não, apesar de o Supabase ter *mais* respondentes distintos (1 883
  vs 1 795). Bate com o bug do io-map §11 (`unique (respondent_id, question, submitted_at)` a
  rejeitar em silêncio perguntas com o mesmo texto, ex. "00. Nome" duplicado). **O Supabase não é
  um espelho completo do histórico.**
- **As linhas `legacy-N`**: 83 respondentes distintos, **4 100 linhas** — não as "~104" que o mapa
  tinha de memória. Este número bate exatamente com o "sem período utilizável" do `02`. Encontrei
  também, só no `data.json`, ~75 respondentes com um ID sintético sequencial (`1`, `2`, `3`...) em
  vez de um ID real do Tally — sinal de um import antigo malfeito, distinto do `legacy-N`.

**Decisões:**

1. **Fonte: Supabase como base, mais um backfill único das ~5 483 linhas em falta lido
   diretamente da Google Sheet** (não do `data.json` — o `data.json` "desaparece eventualmente",
   é um bilhete de ida só para esta migração, nunca uma dependência do sistema novo). Ler a Sheet
   diretamente aqui não contradiz o `08` (zero-Sheets na ingestão contínua) porque é uma leitura
   **única**, de migração, não permanente.
2. **Uma vez, não continuado.** Congela num ponto de corte; o `08` assume dali para a frente
   (ver 6).
3. **Verificação: processo, não fórmula fixa.** O Gonçalo deposita os dados (a Sheet) e o cruzamento
   é feito nessa altura, contando respondentes distintos por fonte — não linhas, dado o bug de
   dedup acima.
4. **As 4 100 linhas `legacy-N` entram como estão**, marcadas "por confirmar" — mesma filosofia do
   `01`/`03`, nunca esconder. Resolver as 83 antes seria trabalho manual sem fim à vista.
5. **Atribuição humana: registada pelo ecrã de curadoria do `08`**, não por um campo negociado à
   parte — a maioria das respostas já chega completa (`01`), e as que não chegam são resolvidas ali,
   no mesmo sítio, pela mesma pessoa. O campo `origem` (`tally` | `sheet_manual` | `legacy`) é o
   mecanismo técnico por trás, preenchido automaticamente consoante a proveniência da linha no
   momento da migração ou da curadoria — não precisa de desenho à parte.
6. **Deduplicação com o `08`: `submitted_at` acima da data de corte.** Tudo o que for migrado agora
   fica até ao momento do corte; quando o `08` ligar a gravar a sério, só busca respostas
   submetidas depois desse corte. Sem sobreposição possível, sem lógica de merge.
