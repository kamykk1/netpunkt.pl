#!/usr/bin/env bash
# Diagnostyka i restart netpunkt-gateway (nginx API na 127.0.0.1:8000).
set -euo pipefail

STACK="${NETPUNKT_STACK_DIR:-/opt/netpunkt-src/deploy/stack}"
ENV_FILE="$STACK/.env"
[[ -f "$ENV_FILE" ]] || { echo "Brak $ENV_FILE" >&2; exit 1; }

grep -q '^GATEWAY_PORT=' "$ENV_FILE" || echo "GATEWAY_PORT=8000" >> "$ENV_FILE"
grep -q '^EDGE_FUNCTIONS_PORT=' "$ENV_FILE" || echo "EDGE_FUNCTIONS_PORT=9000" >> "$ENV_FILE"

cd "$STACK"
echo "Uruchamiam stack API (db, auth, rest, edge, gateway)..."
docker compose --env-file "$ENV_FILE" up -d db auth rest edge

echo "Czekam na edge :9000..."
set -a && source "$ENV_FILE" && set +a
ORIGIN="${SITE_URL:-https://netpunkt.pl}"
ORIGIN="${ORIGIN%/}"
for _ in $(seq 1 40); do
  if curl -sf "http://127.0.0.1:${EDGE_FUNCTIONS_PORT:-9000}/public-financial-offers" -o /dev/null \
    -H "Origin: ${ORIGIN}" -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" 2>/dev/null; then
    break
  fi
  sleep 2
done

docker compose --env-file "$ENV_FILE" up -d --force-recreate gateway
sleep 3

if ss -ltnp 2>/dev/null | grep -q ":${GATEWAY_PORT:-8000}"; then
  echo "OK: nasłuch na 127.0.0.1:${GATEWAY_PORT:-8000}"
  curl -sS -o /dev/null -w "health auth: HTTP %{http_code}\n" \
    "http://127.0.0.1:${GATEWAY_PORT:-8000}/auth/v1/health" || true
else
  echo "BŁĄD: brak nasłuchu na porcie ${GATEWAY_PORT:-8000}" >&2
  docker ps -a --filter name=netpunkt-gateway --format '{{.Names}} {{.Status}}' >&2
  docker logs netpunkt-gateway --tail 50 2>&1 || true
  exit 1
fi