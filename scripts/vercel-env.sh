#!/usr/bin/env bash
# Copia as variáveis de ambiente do .env.local para o projeto Vercel (produção), sem as
# mostrar no ecrã. Correr na raiz do repo, depois de `npx vercel link`.
# A password da app vem de VERCEL_APP_PASSWORD no .env.local (em local a app fica aberta) e
# é gravada na Vercel como APP_PASSWORD.
set -euo pipefail

ENV_FILE=".env.local"
[ -f "$ENV_FILE" ] || { echo "Falta $ENV_FILE"; exit 1; }

valor() { grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }

enviar() { # $1 = nome na Vercel, $2 = valor
  [ -n "$2" ] || { echo "✗ $1 vazio no $ENV_FILE — não enviado"; return 1; }
  npx vercel env rm "$1" production -y >/dev/null 2>&1 || true
  printf '%s' "$2" | npx vercel env add "$1" production >/dev/null
  echo "✓ $1"
}

for nome in DATABASE_URL RSE_CONTRACT_SUPABASE_URL RSE_CONTRACT_SUPABASE_ANON_KEY TALLY_API_KEY RSE_INGEST_ENABLED \
  CRON_SECRET RESOURCE_GURU_CLIENT_ID RESOURCE_GURU_CLIENT_SECRET RESOURCE_GURU_REDIRECT_URI DEFINICOES_PASSWORD; do
  enviar "$nome" "$(valor "$nome")"
done
enviar APP_PASSWORD "$(valor VERCEL_APP_PASSWORD)"
echo "Feito. (A SUPABASE_SERVICE_ROLE_KEY não é usada pela app e não foi enviada.)"
