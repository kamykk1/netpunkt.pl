#!/usr/bin/env bash
# Dodaje wpis crona synchronizacji cashback (co 6 h), jeśli go jeszcze nie ma.
#
#   sudo bash /opt/netpunkt-src/deploy/install-cashback-sync-cron.sh
#
# Wcześniej: SYNC_CRON_SECRET w deploy/stack/.env + update-vps.sh + test run-cashback-sync-vps.sh
set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash $0" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN="$ROOT/deploy/run-cashback-sync-vps.sh"
LOG="/var/log/netpunkt-cashback-sync.log"
MARKER="run-cashback-sync-vps.sh"

if [[ ! -x "$RUN" ]]; then
  chmod +x "$RUN"
fi

touch "$LOG"
chmod 600 "$LOG" 2>/dev/null || true

CRON_LINE="0 */6 * * * /bin/bash ${RUN} >> ${LOG} 2>&1"

EXISTING="$(crontab -l 2>/dev/null || true)"
if printf '%s\n' "$EXISTING" | grep -Fq "$MARKER"; then
  echo "Cron cashback-sync już jest w crontab root — bez zmian."
  exit 0
fi

{
  printf '%s\n' "$EXISTING" | sed '/^$/d'
  echo "$CRON_LINE"
} | crontab -

echo "Dodano cron cashback-sync (co 6 h). Log: $LOG"
echo "Linia: $CRON_LINE"