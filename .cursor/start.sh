#!/usr/bin/env bash
# Uruchamia się przy starcie każdego Cloud Agenta (pole start w environment.json).
# Trzyma serwer deweloperski na porcie 3000; po awarii sam go podnosi.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

log() { printf '[start] %s\n' "$*"; }

ensure_env() {
  if [[ -f "$ROOT/.env" ]]; then
    return 0
  fi
  if [[ -f "$ROOT/deploy/stack/.env" ]]; then
    # shellcheck disable=SC1091
    set -a
    source "$ROOT/deploy/stack/.env"
    set +a
    cat >"$ROOT/.env" <<EOF
VITE_SUPABASE_URL=${API_EXTERNAL_URL:-http://127.0.0.1:8000}
VITE_SUPABASE_ANON_KEY=${ANON_KEY:-public-anon-placeholder}
EOF
    log "Utworzono .env z deploy/stack/.env"
    return 0
  fi
  cat >"$ROOT/.env" <<'EOF'
VITE_SUPABASE_URL=http://127.0.0.1:8000
VITE_SUPABASE_ANON_KEY=public-anon-placeholder
EOF
  log "Utworzono tymczasowy .env (baza jeszcze nie skonfigurowana)"
}

start_database() {
  if ! command -v docker >/dev/null 2>&1; then
    log "Docker niedostępny — pomijam bazę (strona bez logowania)"
    return 0
  fi
  if ! docker info >/dev/null 2>&1 && ! sudo docker info >/dev/null 2>&1; then
    if command -v systemctl >/dev/null 2>&1; then
      sudo systemctl start docker >/dev/null 2>&1 || true
    fi
    if command -v service >/dev/null 2>&1; then
      sudo service docker start >/dev/null 2>&1 || true
    fi
  fi
  if docker info >/dev/null 2>&1 || sudo docker info >/dev/null 2>&1; then
    if [[ -x "$ROOT/deploy/install-database.sh" ]]; then
      log "Stawiam lokalną bazę (Docker)..."
      export GATEWAY_PORT="${GATEWAY_PORT:-8000}"
      export SITE_URL="${SITE_URL:-http://127.0.0.1:3000}"
      export PUBLIC_ORIGIN="${PUBLIC_ORIGIN:-http://127.0.0.1:3000}"
      bash "$ROOT/deploy/install-database.sh" || log "install-database zwrócił błąd — sprawdź deploy/stack"
    fi
  else
    log "Docker nie wstał — strona bez pełnego logowania"
  fi
}

ensure_env
start_database
ensure_env

log "Serwer deweloperski: http://127.0.0.1:3000 (Cursor → Forwarded Ports → 3000)"

# Vite musi żyć cały czas życia agenta; po crashu krótka pauza i ponowny start.
while true; do
  set -a
  # shellcheck disable=SC1091
  [[ -f "$ROOT/.env" ]] && source "$ROOT/.env"
  set +a
  npm run dev || log "Vite zakończył się — restart za 2 s"
  sleep 2
done