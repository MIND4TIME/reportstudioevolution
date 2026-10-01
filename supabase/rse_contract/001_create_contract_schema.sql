-- Contrato de leitura do ReportStudio novo contra a produção real (iisvudxjyuciuytlfiva).
-- Decisão: ticket 04 do mapa ReportStudioEvolution (docs/adr/0001-leitura-via-contrato-de-views.md).
-- Só leitura, aditivo — nunca toca no schema `public` que o m4t-op usa.
-- Correr uma vez no SQL editor do projeto Supabase iisvudxjyuciuytlfiva.

create schema if not exists rse_contract;

create view rse_contract.survey_responses as
select
  respondent_id,
  submission_id,
  submitted_at,
  sigla,
  programa,
  turma,
  client_raw,
  section,
  lang,
  question,
  answer_value,
  answer_text
from public.survey_responses;

create view rse_contract.turma_info as
select
  sigla,
  programa,
  turma,
  formador,
  sessao_inicio,
  sessao_fim,
  ano
from public.turma_info;

create view rse_contract.consultants as
select
  code,
  name,
  color,
  active
from public.consultants;

create view rse_contract.crm_empresas as
select
  sigla,
  nome
from public.crm_empresas;

grant usage on schema rse_contract to anon, authenticated;
grant select on all tables in schema rse_contract to anon, authenticated;
alter default privileges in schema rse_contract grant select on tables to anon, authenticated;
