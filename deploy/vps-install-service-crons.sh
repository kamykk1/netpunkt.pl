#!/usr/bin/env bash
# Instaluje oba crona serwisowe netPunkt (lobby TTL + cashback sync), idempotentnie.
#
#   sudo bash /opt/netpunkt-src/deploy/vps-install-service-crons.sh
#
set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash $0" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

bash "$ROOT/deploy/install-abandon-stale-game-rooms-cron.sh"
bash "$ROOT/deploy/install-cashback-sync-cron.sh"

echo "Crontab root:"
crontab -l 2>/dev/null | grep -E 'abandon-stale|run-cashback-sync' || true