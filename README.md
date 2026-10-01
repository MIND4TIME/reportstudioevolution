# ReportStudio Evolution

Esforço para reconstruir o ReportStudio de forma a que a obtenção do input seja **100% automática**,
mantendo o mesmo output. Planeamento, não construção.

**Começa por aqui:** [map.md](map.md) — destino, decisões fixadas, restrições e o que está em aberto.

```
map.md                  o mapa vivo
issues/                 os 7 tickets (Status: open | claimed | resolved | moved)
assets/                 material de apoio produzido pelo esforço
levantamento/           o mapa anterior, concluído — como o sistema atual funciona
```

## Restrição dura

**Nada aqui pode afetar a produção do ReportStudio atual.** O pipeline vivo
(Tally → Google Sheets → Apps Script 06:20 UTC → GitHub Pages, e a `m4t-op` com o `sync-sheets`
às 06:30) continua intocado. O sistema novo nasce ao lado. O cutover é decisão futura.

## Material de referência

| Ficheiro | O que é |
|---|---|
| [assets/output-inventory.md](assets/output-inventory.md) | O que o relatório produz hoje, secção a secção, e os 8 campos sem os quais uma resposta não chega ao relatório |
| [levantamento/assets/io-map.md](levantamento/assets/io-map.md) | Mapa de I/O do sistema atual: 8 sistemas externos, 13 tabelas, 4 caminhos de escrita, 2 crons |
| [levantamento/assets/tally-inventory.md](levantamento/assets/tally-inventory.md) | Os 37 forms do Tally, quais têm o hidden field `client`, e os identifiers corrompidos em produção |

## Como se trabalha isto

Um ticket por sessão. A sessão marca `Status: claimed` antes de começar, resolve, escreve a resposta
sob `## Answer`, põe `Status: resolved` e acrescenta uma linha às *Decisions so far* do `map.md`.
O que ainda não se consegue formular fica em *Not yet specified*, não em ticket.
