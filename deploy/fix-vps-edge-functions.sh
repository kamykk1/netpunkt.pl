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

# Po certbocie często SITE_URL=https, a ALLOWED_ORIGINS zostaje na http:// — edge wtedy zwraca 403.
python3 - "$ENV_FILE" <<'PY'
import sys
path = sys.argv[1]
lines = open(path, encoding="utf-8").read().splitlines()
kv = {}
for line in lines:
    if "=" in line and not line.strip().startswith("#"):
        k, v = line.split("=", 1)
        kv[k] = v

def norm(s):
    return (s or "").strip().rstrip("/")

def merge_allowed():
    base = kv.get("ALLOWED_ORIGINS", "")
    parts = [norm(p) for p in base.split(",") if norm(p)]
    seen = set(parts)
    for key in ("SITE_URL", "PUBLIC_ORIGIN", "API_EXTERNAL_URL"):
        o = norm(kv.get(key, ""))
        if o and o not in seen:
            parts.append(o)
            seen.add(o)
    preview = "https://netpunkt-podglad.apps.grok.bot"
    if preview not in seen:
        parts.append(preview)
    return ",".join(parts)

merged = merge_allowed()
kv["ALLOWED_ORIGINS"] = merged
out = []
for line in lines:
    if "=" in line and not line.strip().startswith("#"):
        k = line.split("=", 1)[0]
        out.append(f"{k}={kv[k]}")
    else:
        out.append(line)
open(path, "w", encoding="utf-8").write("\n".join(out) + "\n")
print("ALLOWED_ORIGINS zaktualizowane:", merged)
PY

set -a
# shellcheck disable=SC1091
source "$ENV_FILE"
set +a

# Funkcje wymagają dozwolonego Origin (curl bez nagłówka → 403 Forbidden).
TEST_ORIGIN="${SITE_URL:-${API_EXTERNAL_URL:-https://netpunkt.pl}}"
TEST_ORIGIN="${TEST_ORIGIN%/}"

EDGE_PORT="${EDGE_FUNCTIONS_PORT:-9000}"

cd "$STACK"
echo "Pobieram obraz edge-runtime..."
docker compose --env-file "$ENV_FILE" -f docker-compose.yml pull edge

echo "Uruchamiam netpunkt-edge (Deno startuje ~10–30 s)..."
docker compose --env-file "$ENV_FILE" -f docker-compose.yml up -d --force-recreate edge

echo "Czekam na nasłuch :${EDGE_PORT} i healthcheck..."
edge_ok=0
for i in $(seq 1 45); do
  if curl -sf "http://127.0.0.1:${EDGE_PORT}/public-financial-offers" -o /dev/null \
    -H "Origin: ${TEST_ORIGIN}" \
    -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" 2>/dev/null; then
    edge_ok=1
    break
  fi
  if ! docker ps --format '{{.Names}}' | grep -qx netpunkt-edge; then
    echo "netpunkt-edge nie działa — ostatnie logi:" >&2
    docker logs netpunkt-edge --tail 40 2>&1 || true
    exit 1
  fi
  sleep 2
done
if [[ "$edge_ok" -ne 1 ]]; then
  echo "Edge nie odpowiada po 90 s — logi:" >&2
  docker logs netpunkt-edge --tail 60 2>&1 || true
  ss -ltnp | grep ":${EDGE_PORT}" || echo "Brak procesu na porcie ${EDGE_PORT}" >&2
  exit 1
fi

echo "Uruchamiam netpunkt-gateway (po healthy edge)..."
docker compose --env-file "$ENV_FILE" -f docker-compose.yml up -d --force-recreate gateway

echo ""
echo "=== Test edge (bezpośrednio :${EDGE_PORT}) ==="
CURL_EXTRA=(-H "Origin: ${TEST_ORIGIN}" -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}")

curl -sS -o /tmp/np-edge-offers.json -w 'HTTP %{http_code}\n' \
  "http://127.0.0.1:${EDGE_PORT}/public-financial-offers" \
  "${CURL_EXTRA[@]}" || true
head -c 120 /tmp/np-edge-offers.json 2>/dev/null || true
echo ""
if grep -q '"categories"' /tmp/np-edge-offers.json 2>/dev/null; then
  echo "OK: edge zwraca JSON ofert (Origin=${TEST_ORIGIN})"
elif grep -q Forbidden /tmp/np-edge-offers.json 2>/dev/null; then
  echo "UWAGA: 403 — sprawdź ALLOWED_ORIGINS w ${ENV_FILE} (musi zawierać ${TEST_ORIGIN})"
fi

echo "=== Test przez bramkę (:${GATEWAY_PORT:-8000}) ==="
curl -sS -o /tmp/np-gw-offers.json -w 'HTTP %{http_code}\n' \
  "http://127.0.0.1:${GATEWAY_PORT:-8000}/functions/v1/public-financial-offers" \
  "${CURL_EXTRA[@]}" || true
head -c 120 /tmp/np-gw-offers.json 2>/dev/null || true
echo ""

if command -v nginx >/dev/null 2>&1 && grep -q 'location /functions/v1/' /etc/nginx/sites-available/netpunkt 2>/dev/null; then
  echo "=== Test publiczny HTTPS ==="
  curl -sS -o /tmp/np-pub-offers.json -w 'HTTP %{http_code}\n' \
    "https://netpunkt.pl/functions/v1/public-financial-offers" \
    "${CURL_EXTRA[@]}" || true
  head -c 120 /tmp/np-pub-offers.json 2>/dev/null || true
  echo ""
fi