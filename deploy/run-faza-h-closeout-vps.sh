#!/usr/bin/env bash
# Faza H — domknięcie: complete checklist + liczby cashback + (opcjonalnie) E2E prod.
#
#   sudo bash /opt/netpunkt-src/deploy/run-faza-h-closeout-vps.sh
#   RUN_E2E_PROD=1 sudo bash ...   # długo, wymaga /etc/netpunkt/e2e.env
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FAIL=0

if [[ ! -f "$ROOT/deploy/verify-cashback-stores-count-vps.sh" ]]; then
  echo "Brak skryptów z merge #263 — uruchom najpierw:" >&2
  echo "  sudo bash $ROOT/deploy/vps-git-sync.sh main" >&2
  exit 2
fi

run() {
  local title="$1"
  shift
  echo ""
  echo "######## $title ########"
  if "$@"; then
    echo "OK: $title"
  else
    echo "UWAGA: $title" >&2
    FAIL=1
  fi
}

echo "Faza H closeout (repo $(cd "$ROOT" && git rev-parse --short HEAD 2>/dev/null || echo '?'))"

run "Complete checklist" bash "$ROOT/deploy/run-faza-h-complete-checklist-vps.sh"
run "Liczby sklepów cashback" bash "$ROOT/deploy/verify-cashback-stores-count-vps.sh"

if [[ "${RUN_WEBEPARTNERS_SYNC:-0}" == "1" ]]; then
  run "Sync webepartners" bash "$ROOT/deploy/verify-webepartners-cashback-vps.sh"
fi

if [[ "${RUN_ADMITAD_SYNC:-0}" == "1" ]]; then
  run "Sync admitad" bash "$ROOT/deploy/diagnose-cashback-admitad-vps.sh"
fi

if [[ "${RUN_E2E_PROD:-0}" == "1" ]]; then
  if [[ ! -f /etc/netpunkt/e2e.env ]]; then
    echo "Brak /etc/netpunkt/e2e.env — patrz deploy/E2E-KONTA-VPS.md" >&2
    FAIL=1
  else
    run "E2E prod (core + extended)" bash "$ROOT/deploy/run-e2e-prod-vps.sh"
  fi
fi

echo ""
if [[ "$FAIL" -ne 0 ]]; then
  echo "Closeout z UWAGAMI." >&2
  exit 1
fi

echo "Faza H closeout OK."
if [[ "${RUN_E2E_PROD:-0}" != "1" ]]; then
  echo "Regresja: RUN_E2E_PROD=1 sudo bash $0"
fi