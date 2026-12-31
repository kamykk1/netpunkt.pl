#!/usr/bin/env bash
# Uzupełnia shop_prices_cron_secret i shop_weekly_digest_secret w site_settings (≥32 znaki hex),
# jeśli brak lub za krótki. Nie wypisuje wartości.
#
#   sudo bash /opt/netpunkt-src/deploy/ensure-shop-cron-secrets-vps.sh
#   sudo bash /opt/netpunkt-src/deploy/verify-shop-cron-secrets-vps.sh
#
set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash $0" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_DIR="${NETPUNKT_STACK_DIR:-$ROOT/deploy/stack}"

if [[ ! -f "$STACK_DIR/docker-compose.yml" && ! -f "$STACK_DIR/compose.yaml" ]]; then
  echo "Brak stacku Docker w $STACK_DIR" >&2
  exit 1
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "Wymagany openssl" >&2
  exit 1
fi

cd "$STACK_DIR"
compose=(docker compose)
if ! "${compose[@]}" ps --status running db 2>/dev/null | grep -q db; then
  echo "Kontener bazy nie działa — start stacku." >&2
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

set_secret_if_short() {
  local key="$1" new="$2"
  local len
  len="$(masked_len "$key")"
  if [[ "$len" -ge 16 ]]; then
    echo "OK: $key już ustawiony (${len} znaków)."
    return 0
  fi
  psql_q "UPDATE public.site_settings SET setting_value = '${new}', updated_date = now() WHERE setting_key = '${key}';"
  if [[ "$(masked_len "$key")" -lt 16 ]]; then
    psql_q "INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description, created_date, updated_date)
      VALUES ('${key}', '${new}', 'text', 'shop', 'Secret crona sklepu', now(), now())
      ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_date = now();" 2>/dev/null || {
      psql_q "UPDATE public.site_settings SET setting_value = '${new}', updated_date = now() WHERE setting_key = '${key}';"
    }
  fi
  echo "Zapisano $key ($(masked_len "$key") znaków)."
}

prices_len="$(masked_len shop_prices_cron_secret)"
digest_len="$(masked_len shop_weekly_digest_secret)"

if [[ "$prices_len" -ge 16 && "$digest_len" -ge 16 ]]; then
  echo "OK: sekrety sklepu już skonfigurowane (długości: ceny=${prices_len}, digest=${digest_len})."
  exit 0
fi

prices_secret="$(openssl rand -hex 24)"
digest_secret="$(openssl rand -hex 24)"

set_secret_if_short shop_prices_cron_secret "$prices_secret"
set_secret_if_short shop_weekly_digest_secret "$digest_secret"

echo "Kolejność:"
echo "  sudo bash $ROOT/deploy/verify-shop-cron-secrets-vps.sh"
echo "  sudo bash $ROOT/deploy/run-shop-prices-sync-vps.sh"
echo "  sudo bash $ROOT/deploy/install-shop-cron.sh"