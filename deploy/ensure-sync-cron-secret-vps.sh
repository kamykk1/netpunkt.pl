#!/usr/bin/env bash
# Ustawia SYNC_CRON_SECRET w deploy/stack/.env (≥32 znaki hex), jeśli brak lub za krótki.
# Nie wyświetla sekretu po zapisie — tylko informuje o kolejnym kroku.
#
#   sudo bash /opt/netpunkt-src/deploy/ensure-sync-cron-secret-vps.sh
#   sudo bash /opt/netpunkt-src/deploy/update-vps.sh
#   sudo bash /opt/netpunkt-src/deploy/verify-cashback-sync-vps.sh
#
set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash $0" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Brak $ENV_FILE — najpierw install-database / update-vps." >&2
  exit 1
fi

read_secret() {
  grep -E '^SYNC_CRON_SECRET=' "$ENV_FILE" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"' | tr -d "'" || true
}

current="$(read_secret)"
if [[ ${#current} -ge 16 ]]; then
  echo "OK: SYNC_CRON_SECRET już ustawiony w $ENV_FILE (${#current} znaków)."
  echo "Jeśli edge go nie widzi: sudo bash $ROOT/deploy/update-vps.sh"
  exit 0
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "Zainstaluj openssl lub ręcznie dopisz ≥16-znakowy SYNC_CRON_SECRET do $ENV_FILE" >&2
  exit 1
fi

new_secret="$(openssl rand -hex 24)"
cp -a "$ENV_FILE" "${ENV_FILE}.bak.$(date +%Y%m%d%H%M%S)"
if grep -q '^SYNC_CRON_SECRET=' "$ENV_FILE"; then
  sed -i "s/^SYNC_CRON_SECRET=.*/SYNC_CRON_SECRET=${new_secret}/" "$ENV_FILE"
else
  printf '\nSYNC_CRON_SECRET=%s\n' "$new_secret" >> "$ENV_FILE"
fi
chmod 600 "$ENV_FILE" 2>/dev/null || true

echo "Zapisano nowy SYNC_CRON_SECRET w $ENV_FILE (kopia: ${ENV_FILE}.bak.*)."
echo "Kolejność:"
echo "  sudo bash $ROOT/deploy/update-vps.sh"
echo "  sudo bash $ROOT/deploy/verify-cashback-sync-vps.sh"
echo "  sudo bash $ROOT/deploy/run-cashback-sync-vps.sh"