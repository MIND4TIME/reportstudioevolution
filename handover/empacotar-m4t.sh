#!/usr/bin/env bash
# Copia as pastas M4T para uma pasta de entrega, já sem segredos, dependências nem caches.
# Por omissão só SIMULA (lista o que copiava). Para copiar: --apply
#
#   ./empacotar-m4t.sh                 # simula, destino = Drive M4T (m4t IT/handover GF)
#   ./empacotar-m4t.sh --apply         # copia para o Drive M4T
#   ./empacotar-m4t.sh --apply --zip   # copia para ~/Desktop/handover-m4t e faz um zip ao lado
#
# Nunca apaga nada na origem. Nunca envia nada para fora (o Drive é o partilhado da M4T).
set -euo pipefail

ROOT="$HOME/Desktop/CLAUDE"
DRIVE="$HOME/Library/CloudStorage/GoogleDrive-goncalofidalgo@mind4time.com/Shared drives/1. MIND4TIME SERVER 2025/m4t IT/handover GF"
APPLY=0; ZIP=0
for a in "$@"; do case "$a" in --apply) APPLY=1;; --zip) ZIP=1;; *) echo "opção desconhecida: $a"; exit 1;; esac; done
DEST="$DRIVE"; [ "$ZIP" = 1 ] && DEST="$HOME/Desktop/handover-m4t"

PASTAS=(
  "AGENTE COM" "GESTÃO COM" "com" "CRM-RELACIONAL" "asana-crm"
  "OP" "QUALIS" "MLM" "dados"
  "wayfinder-estrutura" "wayfinder-gestao-op" "wayfinder-mr-daf"
  "cerebro-m4t" "radar-relacoes" "linkedin-conectar-ext" "linkedin-publicacoes"
  "m4t-starter" "HUMANS.md" "projetos-HUMANS.html"
)

EXCLUDES=(
  # segredos
  --include='.env*.example' --exclude='.env' --exclude='.env.*' --exclude='.clasprc.json'
  --exclude='settings.local.json'
  # dependências, builds e caches
  --exclude='node_modules' --exclude='.next' --exclude='.pglite' --exclude='.vercel'
  --exclude='__pycache__' --exclude='.venv' --exclude='venv' --exclude='.DS_Store'
  # worktrees do Claude (os branches ficam no .git de cada repo)
  --exclude='.claude/worktrees'
  # dados pessoais do Gonçalo (contactos LinkedIn, relações, Gmail)
  --exclude='AGENTE COM/.scratch/linkedin-caminhos' --exclude='AGENTE COM/.scratch/linkedin-conectar'
  --exclude='radar-relacoes/artefacto'
  # BD antiga do kanban-op: vai para o arquivo M4T à parte (ver ARQUIVAR.md)
  --exclude='dados/backups/kanban-op-old-*'
  # gravações originais (~7 GB): já estão no Drive em m4t IT/m4t RECORDINGS/PROCESSADOS
  --exclude='MLM/fontes/arquivo/*.mp4' --exclude='MLM/fontes/arquivo/*.mov'
  --exclude='MLM/fontes/arquivo/*.m4a'
)

FLAGS=(-a --human-readable --stats)
[ "$APPLY" = 0 ] && FLAGS+=(--dry-run)

echo "Destino: $DEST"; [ "$APPLY" = 0 ] && echo "(SIMULAÇÃO — nada é copiado)"
[ "$APPLY" = 1 ] && mkdir -p "$DEST"
cd "$ROOT"
# m4t-starter é a pasta real; ~/.claude/m4t-starter é só um symlink para ela
rsync "${FLAGS[@]}" "${EXCLUDES[@]}" --relative "${PASTAS[@]}" "$DEST/"

if [ "$APPLY" = 1 ]; then
  echo "== verificação: segredos que tenham escapado"
  find "$DEST" \( -name '.env' -o -name '.env.*' \) ! -name '*.example' -print
  find "$DEST" -type d \( -name node_modules -o -name .pglite \) -print
  if [ "$ZIP" = 1 ]; then
    (cd "$(dirname "$DEST")" && zip -qr "handover-m4t-$(date +%F).zip" "$(basename "$DEST")")
    echo "zip: $(dirname "$DEST")/handover-m4t-$(date +%F).zip"
  fi
fi
