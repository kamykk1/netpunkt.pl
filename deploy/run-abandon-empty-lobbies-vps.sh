#!/usr/bin/env bash
# Jednorazowo: porzuca lobby waiting (sam host > TTL) + active bez ruchu.
# Cron: install-abandon-stale-game-rooms-cron.sh (co 2 min).
#
#   sudo bash /opt/netpunkt-src/deploy/run-abandon-empty-lobbies-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -x "$ROOT/deploy/verify-game-lobby-cleanup-vps.sh" ]]; then
  RUN_ABANDON=0 bash "$ROOT/deploy/verify-game-lobby-cleanup-vps.sh" || true
fi
exec bash "$ROOT/deploy/abandon-stale-game-rooms-cron.sh"