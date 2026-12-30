#!/usr/bin/env bash
# Aktualizacja netpunkt na VPS z GitHub — baza i dane użytkowników zostają (wolumen db-data).
#
# Katalog strony: /var/www/netpunkt.pl (NETPUNKT_APP_DIR)
# Kod źródłowy:   /opt/netpunkt-src (NETPUNKT_SRC_DIR)
#
# Pierwsze uruchomienie (jako root):
#   export NETPUNKT_REPO_URL='https://github.com/kamykk1/netpunkt.pl.git'
#   export NETPUNKT_GIT_BRANCH='main'
#   export NETPUNKT_APP_DIR='/var/www/netpunkt.pl'
#   bash deploy/update-vps.sh
#
# Harmonogram: zobacz deploy/systemd/netpunkt-update.timer

set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash deploy/update-vps.sh" >&2
  exit 1
fi

# sudo -E często NIE przenosi zmiennych — gałąź ustaw w /etc/netpunkt/update.env
if [[ -f /etc/netpunkt/update.env ]]; then
  set -a
  # shellcheck disable=SC1091
  source /etc/netpunkt/update.env
  set +a
fi

REPO_URL="${NETPUNKT_REPO_URL:-https://github.com/kamykk1/netpunkt.pl.git}"
GIT_BRANCH="${NETPUNKT_GIT_BRANCH:-main}"
SRC_DIR="${NETPUNKT_SRC_DIR:-/opt/netpunkt-src}"
APP_DIR="${NETPUNKT_APP_DIR:-/var/www/netpunkt.pl}"
LOG="${NETPUNKT_UPDATE_LOG:-/var/log/netpunkt-update.log}"

info() { printf '[%s] %s\n' "$(date -Iseconds)" "$*" | tee -a "$LOG"; }

mkdir -p "$(dirname "$LOG")"

if [[ ! -d "$SRC_DIR/.git" ]]; then
  info "Klonuję repozytorium do $SRC_DIR"
  rm -rf "$SRC_DIR"
  git clone --branch "$GIT_BRANCH" --depth 1 "$REPO_URL" "$SRC_DIR"
else
  info "Pobieram zmiany ($GIT_BRANCH) z $REPO_URL"
  git -C "$SRC_DIR" fetch origin "$GIT_BRANCH" --depth 1
  git -C "$SRC_DIR" checkout -B "$GIT_BRANCH" FETCH_HEAD 2>/dev/null || git -C "$SRC_DIR" checkout "$GIT_BRANCH"
  if git -C "$SRC_DIR" show-ref --verify --quiet "refs/remotes/origin/${GIT_BRANCH}"; then
    git -C "$SRC_DIR" reset --hard "origin/${GIT_BRANCH}"
  else
    git -C "$SRC_DIR" reset --hard FETCH_HEAD
  fi
fi

STACK="$SRC_DIR/deploy/stack"
if [[ ! -f "$STACK/.env" ]]; then
  info "Brak $STACK/.env — uruchom najpierw: sudo bash $SRC_DIR/deploy/install-vps.sh twoja-domena.pl"
  exit 1
fi

if [[ -f "$SRC_DIR/deploy/merge-allowed-origins.py" ]]; then
  python3 "$SRC_DIR/deploy/merge-allowed-origins.py" "$STACK/.env" | tee -a "$LOG" || true
fi

set -a
# shellcheck disable=SC1090
source "$STACK/.env"
set +a

info "Migracje bazy i usługi Docker (bez kasowania wolumenu Docker)."
bash "$SRC_DIR/deploy/install-database.sh" --no-frontend-env

compose_early() {
  docker compose -f "$STACK/docker-compose.yml" --env-file "$STACK/.env" "$@"
}
if compose_early config --services 2>/dev/null | grep -qx edge; then
  info "Odświeżam edge functions i bramkę API."
  compose_early pull edge 2>/dev/null || true
  compose_early up -d --force-recreate edge gateway
else
  info "Brak serwisu edge w docker-compose (np. gałąź main) — tylko gateway."
  compose_early up -d --force-recreate gateway
fi

info "Buduję frontend (VITE_SUPABASE_URL=$API_EXTERNAL_URL)."
cd "$SRC_DIR"
export VITE_SUPABASE_URL="${API_EXTERNAL_URL}"
export VITE_SUPABASE_ANON_KEY="${ANON_KEY}"
if [[ -f package-lock.json ]]; then
  npm ci
else
  npm install
fi
npm run literaki:dict 2>/dev/null || true
npm run build

deploy_static_to_dir() {
  local target="$1"
  info "Wdrażam pliki statyczne do $target"
  mkdir -p "$target"
  rm -rf "${target:?}/"*
  cp -a dist/. "$target/"
  umask 077
  node -e "
const fs=require('fs');
const path=process.argv[1];
const url=process.argv[2];
const key=process.argv[3];
if (url && key) {
  fs.writeFileSync(path, JSON.stringify({ supabaseUrl: url, anonKey: key }));
}
  " "$target/netpunkt-client-config.json" "${API_EXTERNAL_URL}" "${ANON_KEY}"
  chmod 644 "$target/netpunkt-client-config.json"
  umask 022
  chown -R www-data:www-data "$target"
  chmod -R 755 "$target"
}

deploy_static_to_dir "$APP_DIR"

# Na wielu VPS nginx ma root /var/www/netpunkt, a update domyślnie wgrywa do /var/www/netpunkt.pl.
LEGACY_WWW="${NETPUNKT_LEGACY_APP_DIR:-/var/www/netpunkt}"
if [[ "$LEGACY_WWW" != "$APP_DIR" ]] && { [[ -d "$LEGACY_WWW" ]] || nginx -T 2>/dev/null | grep -qE "root[[:space:]]+${LEGACY_WWW};"; }; then
  deploy_static_to_dir "$LEGACY_WWW"
fi

if command -v nginx >/dev/null 2>&1; then
  if [[ -x "$SRC_DIR/deploy/fix-vps-nginx-api-proxy.sh" ]]; then
    info "Sprawdzam proxy nginx /functions/v1/ → bramka API."
    bash "$SRC_DIR/deploy/fix-vps-nginx-api-proxy.sh" | tee -a "$LOG" || true
  else
    nginx -t && systemctl reload nginx
  fi
fi

DEPLOY_SHA="$(git -C "$SRC_DIR" rev-parse HEAD)"
DEPLOY_SHORT="$(git -C "$SRC_DIR" rev-parse --short HEAD)"
info "Zapisuję metadane wdrożenia w bazie."
compose() {
  docker compose -f "$STACK/docker-compose.yml" --env-file "$STACK/.env" "$@"
}
compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<EOSQL
INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description, created_date, updated_date)
VALUES
  ('app_deployed_git_sha', '${DEPLOY_SHA}', 'text', 'deployment', 'SHA wdrożonego kodu', now(), now()),
  ('app_deployed_at', now()::text, 'text', 'deployment', 'Czas wdrożenia', now(), now()),
  ('app_deployed_branch', '${GIT_BRANCH}', 'text', 'deployment', 'Gałąź Git', now(), now())
ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_date = now();
EOSQL

info "Aktualizacja zakończona. Wersja: ${DEPLOY_SHORT}"
info "Checklist (smoke + Faza G + lobby): sudo bash ${SRC_DIR}/deploy/run-post-merge-checklist-vps.sh"
info "Testy E2E (nie uruchamiaj npm z /root): sudo bash ${SRC_DIR}/deploy/run-e2e-vps.sh [ścieżki spec]"
info "Konfiguracja kont: /etc/netpunkt/e2e.env (wzór: deploy/e2e.env.example)"