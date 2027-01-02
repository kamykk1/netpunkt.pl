#!/usr/bin/env bash
# Faza H — pełne domknięcie operacyjne: sklep + SMTP, cashback, opcjonalnie Faza G.
#
#   sudo bash /opt/netpunkt-src/deploy/vps-git-sync.sh main
#   sudo bash /opt/netpunkt-src/deploy/update-vps.sh
#   sudo bash /opt/netpunkt-src/deploy/run-faza-h-complete-checklist-vps.sh
#
# Opcje env (dziedziczone przez pod-skrypty):
#   SEND_SMTP_TEST=1 TEST_EMAIL=...
#   RUN_DIGEST=1
#   RUN_WEBEPARTNERS_SYNC=1
#   RUN_CASHBACK_ALL=1
#   SKIP_POST_MERGE=1   — bez run-post-merge-checklist na końcu
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FAIL=0

run_part() {
  local title="$1"
  local script="$2"
  echo ""
  echo "============================================================"
  echo " $title"
  echo "============================================================"
  local ec=0
  bash "$script" || ec=$?
  if [[ "$ec" -eq 0 ]]; then
    echo "OK: $title"
  else
    echo "UWAGA: $title (kod $ec) — szczegóły w logu powyżej" >&2
    if [[ "$title" == "Sklep + SMTP" ]]; then
      echo "  Ponów: sudo bash $script" >&2
      echo "  Lub: SPF_DKIM_STRICT=0 SHOP_SYNC_STRICT=0 sudo bash $script" >&2
    fi
    FAIL=1
  fi
}

require_script() {
  if [[ ! -f "$1" ]]; then
    echo "Brak pliku: $1" >&2
    echo "Najpierw: sudo bash $ROOT/deploy/vps-git-sync.sh main (nie uruchamiaj checklisty na starym kodzie)." >&2
    exit 2
  fi
}

echo "Faza H — complete checklist (repo: $ROOT)"
require_script "$ROOT/deploy/run-faza-h-operational-checklist-vps.sh"
require_script "$ROOT/deploy/run-faza-h-cashback-checklist-vps.sh"

run_part "Sklep + SMTP" "$ROOT/deploy/run-faza-h-operational-checklist-vps.sh"
run_part "Cashback" "$ROOT/deploy/run-faza-h-cashback-checklist-vps.sh"

if [[ "${SKIP_POST_MERGE:-0}" != "1" ]]; then
  run_part "Post-merge (Faza G + smoke)" "$ROOT/deploy/run-post-merge-checklist-vps.sh"
fi

echo ""
if [[ "$FAIL" -ne 0 ]]; then
  echo "Faza H complete — część kroków z UWAGAMI." >&2
  exit 1
fi

echo "Faza H complete OK."
echo "Opcjonalnie regresja: sudo bash $ROOT/deploy/run-e2e-prod-vps.sh"