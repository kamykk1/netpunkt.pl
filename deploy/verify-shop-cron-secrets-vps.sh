#!/usr/bin/env bash
# Sprawdza długość sekretów cronów sklepu (bez wartości).
#
#   sudo bash /opt/netpunkt-src/deploy/verify-shop-cron-secrets-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_DIR="${NETPUNKT_STACK_DIR:-$ROOT/deploy/stack}"
FAIL=0

warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }

if [[ ! -f "$STACK_DIR/docker-compose.yml" && ! -f "$STACK_DIR/compose.yaml" ]]; then
  warn "Brak stacku Docker w $STACK_DIR"
  exit 1
fi

cd "$STACK_DIR"
compose=(docker compose)
if ! "${compose[@]}" ps --status running db 2>/dev/null | grep -q db; then
  warn "Kontener bazy nie działa"
  exit 1
fi

psql_q() {
  "${compose[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -tA -c "$1" </dev/null
}

masked_len() {
  local n
  n="$(psql_q "SELECT COALESCE(length(trim(setting_value)), 0) FROM public.site_settings WHERE setting_key = '$1' LIMIT 1;" | tr -d '[:space:]')"
  echo "${n:-0}"
}

for key in shop_prices_cron_secret shop_weekly_digest_secret; do
  len="$(masked_len "$key")"
  if [[ "$len" -ge 16 ]]; then
    ok "$key w site_settings (${len} znaków)"
  else
    warn "$key za króki lub brak — sudo bash $ROOT/deploy/ensure-shop-cron-secrets-vps.sh"
  fi
done

if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi

echo "Sekrety sklepu gotowe — test: sudo bash $ROOT/deploy/run-shop-prices-sync-vps.sh"