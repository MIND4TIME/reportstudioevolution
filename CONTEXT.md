# ReportStudio Evolution

Glossário do esforço de planeamento que decide como o ReportStudio novo (repo próprio) obtém o
seu input sem intervenção manual, sem afetar a produção atual da `m4t-op`.

## Language

**Resposta**:
Uma linha de `survey_responses` — o que o inquirido preencheu no Tally, uma pergunta respondida.
Dado operacional, gerado pelo pipeline de ingestão; o repo novo lê-o, nunca o edita.
_Avoid_: dado, entrada, input (reservar "resposta" para uma linha do survey especificamente)

**Curadoria**:
A configuração humana que decide *como* uma resposta aparece no relatório — títulos, rótulos,
que perguntas abertas mostrar, o que está arquivado. Vive nas tabelas `report_*`. É editorial,
não é dado do survey, e o repo novo passa a ser o único dono dela (ver `docs/adr/0001`).
_Avoid_: config, metadata

**Contrato de leitura**:
A camada fina de views/RPC pela qual o repo novo lê a Supabase de produção real
(`iisvudxjyuciuytlfiva`), em vez de tabelas cruas. É a fronteira formal entre a `m4t-op` e o
repo novo: o esquema por baixo pode mudar livremente desde que o contrato (a view) se mantenha.
_Avoid_: API, integração, ligação

**Produção real**:
`iisvudxjyuciuytlfiva` — o projeto Supabase que de facto serve `qualisdashboard.vercel.app`,
apesar de rotulado "M4T-DEV" no dashboard. `myvnjnvnthzxshxidnwu` (rotulado "FLOWISE") está
inativo e não é a `m4t-op`. Nunca confiar no rótulo do dashboard sem verificar ao vivo.
_Avoid_: "a base myvnjn", "a prod" sem qualificar qual
