#!/usr/bin/env bash
# Szybki smoke po update-vps.sh (RLS gier + opcjonalnie Mahjong E2E rig).
#
#   sudo bash /opt/netpunkt-src/deploy/post-deploy-smoke-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "=== RLS gier ==="
bash "$ROOT/deploy/verify-game-rls-vps.sh"

echo "=== Mahjong E2E rig (opcjonalnie) ==="
if bash "$ROOT/deploy/verify-mahjong-e2e-rig-vps.sh"; then
  :
else
  echo "Mahjong rig nieaktywny — test wygranej pozostanie skipped (OK na produkcji)." >&2
fi

echo "=== Cron root (informacyjnie) ==="
CRON_ROOT="$(crontab -l 2>/dev/null || true)"
for marker in abandon-stale-game-rooms-cron.sh run-cashback-sync-vps.sh; do
  if printf '%s\n' "$CRON_ROOT" | grep -Fq "$marker"; then
    echo "OK: cron zawiera $marker"
  else
    echo "Brak crona: $marker (opcjonalnie install-*-cron.sh)" >&2
  fi
done

echo "=== Smoke zakończony ==="