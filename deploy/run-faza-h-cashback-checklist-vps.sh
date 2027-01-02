#!/usr/bin/env bash
# Faza H — cashback: sekret crona, hub partnerów, opcjonalny sync webepartners.
#
#   sudo bash /opt/netpunkt-src/deploy/run-faza-h-cashback-checklist-vps.sh
#   RUN_WEBEPARTNERS_SYNC=1 sudo bash ...   # pełny import webepartners (wymaga kluczy)
#   RUN_CASHBACK_ALL=1 sudo bash ...         # run-cashback-sync-vps.sh (wszystkie włączone sieci)
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FAIL=0

step() {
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

echo "Faza H — cashback (patrz POST_DEPLOY_CHECKLIST.md → webepartners)"

step "Sekret crona SYNC_CRON_SECRET" bash "$ROOT/deploy/ensure-sync-cron-secret-vps.sh"
step "Gotowość cashback-sync" bash "$ROOT/deploy/verify-cashback-sync-vps.sh"

echo ""
echo "######## Hub partnerów (panel — bez ujawniania sekretów) ########"
if bash "$ROOT/deploy/verify-affiliate-hub-vps.sh"; then
  echo "OK: affiliate hub"
else
  echo "UWAGA: uzupełnij klucze w Admin → Partnerzy → Synchronizacja sieci" >&2
  FAIL=1
fi

if [[ "${RUN_CASHBACK_ALL:-0}" == "1" ]]; then
  step "Sync cashback (wszystkie sieci)" bash "$ROOT/deploy/run-cashback-sync-vps.sh"
fi

if [[ "${RUN_WEBEPARTNERS_SYNC:-0}" == "1" ]]; then
  step "Sync webepartners.pl" bash "$ROOT/deploy/verify-webepartners-cashback-vps.sh"
fi

echo ""
if [[ "$FAIL" -ne 0 ]]; then
  echo "Cashback — napraw UWAGI (klucze / sekret / update-vps.sh)." >&2
  exit 1
fi

bash "$ROOT/deploy/verify-cashback-stores-count-vps.sh" || true

echo "Cashback checklist OK."
echo "Ręczny pełny sync: sudo bash $ROOT/deploy/run-cashback-sync-vps.sh"
echo "Admitad: sudo bash $ROOT/deploy/diagnose-cashback-admitad-vps.sh"
echo "Closeout: sudo bash $ROOT/deploy/run-faza-h-closeout-vps.sh"
echo "Cron: sudo bash $ROOT/deploy/vps-install-service-crons.sh (co 6 h)"