#!/usr/bin/env bash
# Dodaje crony sklepu (sync cen + digest), jeśli ich jeszcze nie ma.
#
#   sudo bash /opt/netpunkt-src/deploy/install-shop-cron.sh
#
# Wcześniej: ensure-shop-cron-secrets-vps.sh + test run-shop-prices-sync-vps.sh
set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash $0" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PRICES_RUN="$ROOT/deploy/run-shop-prices-sync-vps.sh"
DIGEST_RUN="$ROOT/deploy/run-shop-weekly-digest-vps.sh"
ALERTS_RUN="$ROOT/deploy/run-shop-alert-emails-vps.sh"
LOG_P="/var/log/netpunkt-shop-prices-sync.log"
LOG_D="/var/log/netpunkt-shop-weekly-digest.log"
LOG_A="/var/log/netpunkt-shop-alert-emails.log"

for f in "$PRICES_RUN" "$DIGEST_RUN" "$ALERTS_RUN"; do
  [[ -x "$f" ]] || chmod +x "$f"
done
touch "$LOG_P" "$LOG_D" "$LOG_A"
chmod 600 "$LOG_P" "$LOG_D" "$LOG_A" 2>/dev/null || true

CRON_PRICES="0 */6 * * * /bin/bash ${PRICES_RUN} >> ${LOG_P} 2>&1"
CRON_DIGEST="0 8 * * 1 /bin/bash ${DIGEST_RUN} >> ${LOG_D} 2>&1"
CRON_ALERTS="*/15 * * * * /bin/bash ${ALERTS_RUN} >> ${LOG_A} 2>&1"

EXISTING="$(crontab -l 2>/dev/null || true)"
NEW="$EXISTING"

if ! printf '%s\n' "$EXISTING" | grep -Fq "run-shop-prices-sync-vps.sh"; then
  NEW="${NEW}"$'\n'"${CRON_PRICES}"
  echo "Dodano cron sync cen sklepu (co 6 h). Log: $LOG_P"
fi

if ! printf '%s\n' "$EXISTING" | grep -Fq "run-shop-weekly-digest-vps.sh"; then
  NEW="${NEW}"$'\n'"${CRON_DIGEST}"
  echo "Dodano cron digest sklepu (pon 08:00). Log: $LOG_D"
fi

if ! printf '%s\n' "$EXISTING" | grep -Fq "run-shop-alert-emails-vps.sh"; then
  NEW="${NEW}"$'\n'"${CRON_ALERTS}"
  echo "Dodano cron maili alertów sklepu (co 15 min). Log: $LOG_A"
fi

if [[ "$NEW" == "$EXISTING" ]]; then
  echo "Crony sklepu już są w crontab root — bez zmian."
  exit 0
fi

printf '%s\n' "$NEW" | sed '/^$/d' | crontab -
echo "Crontab zaktualizowany."