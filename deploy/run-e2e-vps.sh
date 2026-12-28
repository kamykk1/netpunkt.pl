#!/usr/bin/env bash
# Testy E2E Playwright przeciwko działającej stronie na VPS (bez vite preview).
#
#   sudo mkdir -p /etc/netpunkt
#   sudo cp deploy/e2e.env.example /etc/netpunkt/e2e.env
#   sudo nano /etc/netpunkt/e2e.env   # hasło i domena
#   sudo chmod 600 /etc/netpunkt/e2e.env
#   sudo bash /opt/netpunkt-src/deploy/run-e2e-vps.sh
#
set -euo pipefail

SRC_DIR="${NETPUNKT_SRC_DIR:-/opt/netpunkt-src}"
if [[ -f /etc/netpunkt/e2e.env ]]; then
  set -a
  # shellcheck disable=SC1091
  source /etc/netpunkt/e2e.env
  set +a
fi

if [[ -z "${E2E_TEST_EMAIL:-}" || -z "${E2E_TEST_PASSWORD:-}" ]]; then
  echo "Brak E2E_TEST_EMAIL / E2E_TEST_PASSWORD." >&2
  echo "Uzupełnij /etc/netpunkt/e2e.env (patrz deploy/e2e.env.example)." >&2
  exit 1
fi

export PLAYWRIGHT_SKIP_SERVER="${PLAYWRIGHT_SKIP_SERVER:-1}"
export PLAYWRIGHT_BASE_URL="${PLAYWRIGHT_BASE_URL:-https://netpunkt.pl}"

case "${PLAYWRIGHT_BASE_URL}" in
  *twoja-domena*|*example.com*|http://localhost*)
    echo "Nieprawidłowy PLAYWRIGHT_BASE_URL=${PLAYWRIGHT_BASE_URL}" >&2
    echo "W /etc/netpunkt/e2e.env ustaw np. PLAYWRIGHT_BASE_URL=https://netpunkt.pl" >&2
    exit 1
    ;;
esac

if [[ ! -f "$SRC_DIR/package.json" ]]; then
  echo "Brak projektu w $SRC_DIR — uruchom update-vps.sh lub clone." >&2
  exit 1
fi

cd "$SRC_DIR"
echo "E2E → $PLAYWRIGHT_BASE_URL (konto 1: $E2E_TEST_EMAIL)"
if [[ -n "${E2E_TEST_EMAIL_2:-}" ]]; then
  echo "E2E konto 2: $E2E_TEST_EMAIL_2"
fi
if [[ -n "${E2E_TEST_EMAIL_3:-}" ]]; then
  echo "E2E konto 3: $E2E_TEST_EMAIL_3"
fi
if [[ -n "${E2E_TEST_EMAIL_4:-}" ]]; then
  echo "E2E konto 4: $E2E_TEST_EMAIL_4"
fi

if [[ -f package-lock.json ]]; then
  npm ci
else
  npm install
fi

npx playwright install chromium
if command -v playwright >/dev/null 2>&1; then
  playwright install-deps chromium 2>/dev/null || true
fi
npx playwright install-deps chromium 2>/dev/null || {
  echo "Uwaga: install-deps nie powiodło się — na Debian/Ubuntu może być potrzebne: npx playwright install-deps" >&2
}

export E2E_SERIAL=1

if [[ $# -gt 0 ]]; then
  echo "Uruchamiam wybrane specyfikacje: $*"
  npm run test:e2e -- "$@"
else
  echo "Specyfikacje: smoke, vps-auth, user-routes, admin-tabs, extended-*, navigation, multiplayer (~102+ z setupem)"
  npm run test:e2e
fi