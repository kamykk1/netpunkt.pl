#!/usr/bin/env bash
# Dodaje wpis crona porzucania starych pokoi waiting (co 2 min), jeśli go jeszcze nie ma.
#
#   sudo bash /opt/netpunkt-src/deploy/install-abandon-stale-game-rooms-cron.sh
#
# TTL: Admin → Gry (`games_waiting_room_ttl_minutes`, `games_stale_active_ttl_minutes`).
set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash $0" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN="$ROOT/deploy/abandon-stale-game-rooms-cron.sh"
LOG="/var/log/netpunkt-abandon-rooms.log"
MARKER="abandon-stale-game-rooms-cron.sh"

if [[ ! -x "$RUN" ]]; then
  chmod +x "$RUN"
fi

touch "$LOG"
chmod 600 "$LOG" 2>/dev/null || true

CRON_LINE="*/2 * * * * /bin/bash ${RUN} >> ${LOG} 2>&1"

EXISTING="$(crontab -l 2>/dev/null || true)"
if printf '%s\n' "$EXISTING" | grep -Fq "$MARKER"; then
  echo "Cron abandon-stale-game-rooms już jest w crontab root — bez zmian."
  exit 0
fi

{
  printf '%s\n' "$EXISTING" | sed '/^$/d'
  echo "$CRON_LINE"
} | crontab -

echo "Dodano cron abandon-stale-game-rooms (co 2 min). Log: $LOG"
echo "Linia: $CRON_LINE"