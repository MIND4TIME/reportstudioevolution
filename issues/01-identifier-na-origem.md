# 01 — Garantir o identifier na origem

Type: grilling
Status: decided

## Question
A Q1 decidiu: corrigir na origem, para que a correção manual na Sheet deixe de ser precisa.
Falta decidir **o que muda para que isso seja verdade**.

O que já se sabe:
- Nos 8 forms verificados no Tally, **todos** têm o hidden field `client` e em todos vinha
  preenchido, em 4 tokens `SIGLA PROGRAMA TURMA mês.AA`. O contrato existe e funciona.
- Mas há identifiers partidos em produção: um com o carácter de controlo **U+0016** no lugar do
  espaço (`CTW CIO T7<SYN>jun. 26`) e outro com espaço a mais (`CTW CIO T8 set. 26`). Nenhum pode
  ter vindo do `/api/op/generate`, que normaliza espaços — vieram de colagem à mão.
- ~2.146 linhas chegaram sem cliente nenhum, e clientes inteiros (ESTEVE, MCT, CTCP, BLIP, ADIDAS)
  só têm atribuição porque foi escrita à mão na Sheet.

Decidir:

1. **Quem pode criar um link de survey.** Só o gerador? Se sim, o que impede alguém de copiar o
   `fill_url` do Tally e mandá-lo sem `?client=`?
2. **Os links e QR já em circulação.** Há códigos QR impressos e links em emails antigos que
   continuam a funcionar e podem trazer identifiers velhos ou nenhum. Expiram? Redirecionam?
   Ficam a apontar para um form que rejeita submissões sem `client`?
3. **Validação no momento da submissão.** Um identifier que não bata com nenhuma turma conhecida
   deve ser recusado, aceite-e-sinalizado, ou aceite em silêncio como hoje?
4. **Normalização defensiva.** Mesmo com tudo certo na origem, o parsing deve deixar de confiar no
   `\s` do JavaScript (que não apanha U+0016) e normalizar agressivamente?
5. **O que conta como falha aceitável.** Se uma submissão chegar sem identifier utilizável, o que
   acontece — e quem fica a saber?

## Decided (grilling, 15 set 2026)

Factos levantados no código do `m4t-op` antes de decidir: `/api/op/generate` não tem nenhuma
verificação de autenticação, e o repo não tem login de aplicação nenhum (sem `middleware.ts`, sem
NextAuth/Clerk — os `/api/auth/*` existentes são OAuth do Google/Resource Guru para integrações,
não login de utilizador). O parsing de `client_raw` (`split(/\s+/)`) está duplicado em 6 sítios
(`lib/tallyApi.ts` ×2, `lib/tally.ts`, `app/api/op/reports/data/route.ts`, `lib/resourceGuru.ts`
×2, `lib/propostaMatch.ts`, `app/api/op/reconcile-legacy/route.ts`), nenhum limpa caracteres de
controlo Unicode. O webhook (`/api/webhooks/survey`) já não grava respostas — só regista forms
novos; quem parseia o identifier de facto é o `sync-sheets`, num cron diário em lote, que conta
`rowsBlankIdentifier` sem ninguém ler o contador.

| | Decisão |
|---|---|
| **Q1** | Sem bloqueio na origem. `/api/op/generate` fica best-effort — o Tally não permite tornar o hidden field `client` obrigatório, por isso copiar o `fill_url` nu é incontornável nesse ponto. Todo o robustecimento vive na validação de submissão (Q3). |
| **Q2** | Nada muda nos links/QR já em circulação. A restrição dura do mapa impede tocar no Tally em produção, e a Q3 já garante que o que esses links trazem nunca é rejeitado — só entra na fila de "por resolver". |
| **Q3** | Nunca descartar uma linha. No ponto de leitura do repo novo (não pode ser na submissão em si, por causa da restrição dura), um identifier que não bata com nenhuma turma conhecida é marcado alto, não escondido nem descartado — curadoria humana resolve depois, como já acontece com ESTEVE/MCT/CTCP/BLIP/ADIDAS hoje. |
| **Q4** | Consolidar os 6 sítios de parsing numa única função (a `parseIdentifier` já existe em `lib/tallyApi.ts`) e normalizar agressivamente ali — tirar `\p{Cc}`/`\p{Cf}` (caracteres de controlo/formatação Unicode), colapsar espaços, trim — antes do split. |
| **Q5** | Lista de "identifiers por resolver" na UI de admin do repo novo, **mais** aviso ativo (digest agendado) quando a lista não está vazia. Fica dentro desta ticket — não adiado para o item de observabilidade mais lato do mapa (esse continua a cobrir o pipeline inteiro, não só o identifier). |
