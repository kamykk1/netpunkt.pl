#!/usr/bin/env bash
# Checklist po mergu na main — smoke, Faza G, sprzątanie lobby (nie robi git pull).
#
#   sudo bash /opt/netpunkt-src/deploy/vps-git-sync.sh main
#   sudo bash /opt/netpunkt-src/deploy/update-vps.sh
#   sudo bash /opt/netpunkt-src/deploy/run-post-merge-checklist-vps.sh
#
# Opcje env: RUN_WEBEPARTNERS_SYNC=1, REQUIRE_OUTBOUND=1 (twarde maile)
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

echo "Repo: $ROOT"
echo "Przed checklistą: vps-git-sync main + update-vps.sh (migracje + front + edge)."

step "post-deploy-smoke" bash "$ROOT/deploy/post-deploy-smoke-vps.sh"
step "verify-faza-g" bash "$ROOT/deploy/verify-faza-g-vps.sh"
step "lobby-abandon" bash "$ROOT/deploy/run-abandon-empty-lobbies-vps.sh"

echo ""
if [[ "$FAIL" -ne 0 ]]; then
  echo "Checklist zakończony z UWAGAMI — szczegóły powyżej i POST_DEPLOY_CHECKLIST.md" >&2
  exit 1
fi

echo ""
echo "=== Partnerzy / cashback (informacyjnie) ==="
if [[ -x "$ROOT/deploy/verify-affiliate-hub-vps.sh" ]]; then
  bash "$ROOT/deploy/verify-affiliate-hub-vps.sh" || info "Partnerzy — uzupełnij klucze w panelu"
fi

echo ""
echo "Checklist post-merge OK."
echo "Panel: Admin → Ustawienia → Gry → Wyczyść wiszące pokoje (jeśli coś zostało)."
echo "Regulamin: Admin → Regulamin i zasady."
echo "Opcjonalnie E2E prod: sudo bash $ROOT/deploy/run-e2e-prod-vps.sh (długo, wymaga /etc/netpunkt/e2e.env)."