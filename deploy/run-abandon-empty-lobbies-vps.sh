#!/usr/bin/env bash
# Jednorazowo lub ręcznie: porzuca pokoje waiting bez gościa (tylko host > TTL).
# Cron: install-abandon-stale-game-rooms-cron.sh (co 2 min).
#
#   sudo bash /opt/netpunkt-src/deploy/run-abandon-empty-lobbies-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
exec bash "$ROOT/deploy/abandon-stale-game-rooms-cron.sh"