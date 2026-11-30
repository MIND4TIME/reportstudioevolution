-- Passwords da app e das Definições, mudáveis nas Definições → Passwords. Só o hash (PBKDF2).
-- Sem linha para uma porta, vale a variável de ambiente (APP_PASSWORD / DEFINICOES_PASSWORD).
-- O hash é também a chave que assina os cookies: mudar a password termina as sessões dessa porta.

create table if not exists report_passwords (
  porta text primary key check (porta in ('app', 'definicoes')),
  salt text not null,
  hash text not null,
  updated_at timestamptz not null default now()
);
