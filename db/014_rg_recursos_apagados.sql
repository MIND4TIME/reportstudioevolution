-- Recursos apagados no Resource Guru (a API já não devolve o nome, mas os bookings antigos continuam
-- a apontar para eles). Mapeados à mão para a sigla do formador em Definições → QUALIS, para a
-- sugestão de "quem deu?" não os perder.
create table if not exists rg_recursos_apagados (
  resource_id integer primary key,
  sigla text not null,
  updated_at timestamptz not null default now()
);
