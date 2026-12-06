#!/usr/bin/env bash
# Uruchamia / odświeża kontener edge-runtime i bramkę API na VPS.
# Wcześniej stary stack nie proxyował /functions/v1/* do Deno → 404/HTML w Centrum finansowym.
#
#   bash /opt/netpunkt-src/deploy/fix-vps-edge-functions.sh
set -euo pipefail

SRC="${NETPUNKT_SRC_DIR:-/opt/netpunkt-src}"
STACK="$SRC/deploy/stack"
ENV_FILE="$STACK/.env"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Brak $ENV_FILE — uruchom install-vps.sh" >&2
  exit 1
fi

if ! grep -q '^EDGE_FUNCTIONS_PORT=' "$ENV_FILE"; then
  echo "EDGE_FUNCTIONS_PORT=9000" >> "$ENV_FILE"
fi
if ! grep -q '^FUNCTIONS_VERIFY_JWT=' "$ENV_FILE"; then
  echo "FUNCTIONS_VERIFY_JWT=false" >> "$ENV_FILE"
fi

set -a
# shellcheck disable=SC1091
source "$ENV_FILE"
set +a

cd "$STACK"
echo "Pobieram obraz edge-runtime i uruchamiam netpunkt-edge + netpunkt-gateway..."
docker compose --env-file "$ENV_FILE" -f docker-compose.yml pull edge
docker compose --env-file "$ENV_FILE" -f docker-compose.yml up -d --force-recreate edge gateway

echo "Czekam na port ${EDGE_FUNCTIONS_PORT:-9000}..."
for _ in $(seq 1 30); do
  if curl -sf "http://127.0.0.1:${EDGE_FUNCTIONS_PORT:-9000}/public-client-config" -o /dev/null \
    -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" 2>/dev/null; then
    break
  fi
  sleep 2
done

echo ""
echo "=== Test edge (bezpośrednio :${EDGE_FUNCTIONS_PORT:-9000}) ==="
curl -sS -o /tmp/np-edge-offers.json -w 'HTTP %{http_code}\n' \
  "http://127.0.0.1:${EDGE_FUNCTIONS_PORT:-9000}/public-financial-offers" \
  -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" || true
head -c 120 /tmp/np-edge-offers.json 2>/dev/null || true
echo ""

echo "=== Test przez bramkę (:${GATEWAY_PORT:-8000}) ==="
curl -sS -o /tmp/np-gw-offers.json -w 'HTTP %{http_code}\n' \
  "http://127.0.0.1:${GATEWAY_PORT:-8000}/functions/v1/public-financial-offers" \
  -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" || true
head -c 120 /tmp/np-gw-offers.json 2>/dev/null || true
echo ""

if command -v nginx >/dev/null 2>&1 && grep -q 'location /functions/v1/' /etc/nginx/sites-available/netpunkt 2>/dev/null; then
  echo "=== Test publiczny HTTPS ==="
  curl -sS -o /tmp/np-pub-offers.json -w 'HTTP %{http_code}\n' \
    "https://netpunkt.pl/functions/v1/public-financial-offers" \
    -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" || true
  head -c 120 /tmp/np-pub-offers.json 2>/dev/null || true
  echo ""
fi