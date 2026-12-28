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

echo "=== Smoke zakończony ==="