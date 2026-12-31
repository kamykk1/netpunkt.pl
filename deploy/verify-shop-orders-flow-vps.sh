#!/usr/bin/env bash
# Smoke: edge sklepu (401 na zły secret cen, OPTIONS na media).
#   BASE_URL=https://netpunkt.pl bash deploy/verify-shop-orders-flow-vps.sh
# Na VPS bez publicznego URL: ustaw BASE_URL z PUBLIC_ORIGIN w deploy/stack/.env
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck source=/dev/null
  set -a; source "$ENV_FILE"; set +a
fi
BASE_URL="${BASE_URL:-${PUBLIC_ORIGIN:-https://netpunkt.pl}}"
BASE_URL="${BASE_URL%/}"

code_prices="$(curl -sS -o /dev/null -w '%{http_code}' -X POST \
  "${BASE_URL}/functions/v1/sync-shop-product-prices" \
  -H "x-shop-prices-secret: invalid")"
echo "sync_prices=${code_prices} (oczekiwane 401)"

code_media="$(curl -sS -o /dev/null -w '%{http_code}' -X OPTIONS \
  "${BASE_URL}/functions/v1/sync-shop-product-media")"
echo "sync_media_OPTIONS=${code_media}"

if [[ "$code_prices" != "401" ]]; then
  echo "Nieoczekiwany kod sync-shop-product-prices (chciano 401)." >&2
  exit 1
fi

echo "OK: endpointy sklepu odpowiadają."