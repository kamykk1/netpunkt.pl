#!/usr/bin/env bash
# Wywołuje edge sync-shop-product-prices (secret z site_settings).
#
#   sudo bash /opt/netpunkt-src/deploy/run-shop-prices-sync-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
STACK_DIR="${NETPUNKT_STACK_DIR:-$ROOT/deploy/stack}"

set -a
# shellcheck source=/dev/null
[[ -f "$ENV_FILE" ]] && source "$ENV_FILE"
set +a

BASE="${PUBLIC_ORIGIN:-${API_EXTERNAL_URL:-}}"
GATEWAY_PORT="${GATEWAY_PORT:-8000}"
if [[ -z "${BASE// }" ]]; then
  echo "Ustaw PUBLIC_ORIGIN lub API_EXTERNAL_URL w $ENV_FILE" >&2
  exit 1
fi

cd "$STACK_DIR"
compose=(docker compose)
SECRET="$("${compose[@]}" exec -T db psql -U postgres -d postgres -tA -c \
  "SELECT trim(setting_value) FROM public.site_settings WHERE setting_key = 'shop_prices_cron_secret' LIMIT 1;" </dev/null | tr -d '[:space:]')"

if [[ ${#SECRET} -lt 16 ]]; then
  echo "shop_prices_cron_secret w bazie musi mieć ≥16 znaków — ensure-shop-cron-secrets-vps.sh" >&2
  exit 1
fi

PUBLIC_HOST="${BASE#*://}"
PUBLIC_HOST="${PUBLIC_HOST%%/*}"

if [[ "${SHOP_SYNC_USE_PUBLIC:-0}" == "1" ]]; then
  URL="${BASE%/}/functions/v1/sync-shop-product-prices"
  CURL_EXTRA=()
else
  URL="http://127.0.0.1:${GATEWAY_PORT}/functions/v1/sync-shop-product-prices"
  CURL_EXTRA=(-H "Host: ${PUBLIC_HOST}")
fi

echo "$(date -Is) POST $URL"
code="$(curl -sS -o /tmp/netpunkt-shop-prices-sync.json -w '%{http_code}' -X POST "$URL" \
  "${CURL_EXTRA[@]}" \
  -H "x-shop-prices-secret: ${SECRET}")"
echo "HTTP $code"
head -c 800 /tmp/netpunkt-shop-prices-sync.json 2>/dev/null; echo
if command -v python3 >/dev/null 2>&1 && [[ -f /tmp/netpunkt-shop-prices-sync.json ]]; then
  python3 -c "
import json
with open('/tmp/netpunkt-shop-prices-sync.json') as f:
    d = json.load(f)
ok = sum(1 for r in d.get('results', []) if r.get('ok'))
fail = sum(1 for r in d.get('results', []) if not r.get('ok'))
print(f'Podsumowanie: {ok} OK, {fail} błędów (max_per_run={d.get(\"max_per_run\")})')
for r in d.get('results', []):
    if not r.get('ok'):
        print(f\"  - {r.get('id')}: {r.get('error')}\")
" 2>/dev/null || true
fi

if [[ "$code" != "200" ]]; then
  echo "Jeśli 500: sudo bash $ROOT/deploy/diagnose-shop-prices-sync-vps.sh" >&2
  echo "Upewnij się: vps-git-sync main + update-vps.sh (edge + migracje)." >&2
  exit 1
fi
echo "sync-shop-product-prices OK"