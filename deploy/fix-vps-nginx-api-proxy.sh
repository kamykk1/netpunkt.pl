#!/usr/bin/env bash
# Uzupełnia nginx o proxy /functions/v1/ (Centrum finansowe, edge functions).
# Stary instalator miał tylko location = /functions/v1/public-client-config → reszta szła w SPA (HTML).
# Uruchom na VPS: bash /opt/netpunkt-src/deploy/fix-vps-nginx-api-proxy.sh
set -euo pipefail

GATEWAY="${GATEWAY_PORT:-8000}"
SITE=""
for f in /etc/nginx/sites-available/netpunkt /etc/nginx/sites-enabled/netpunkt; do
  [[ -f "$f" ]] && SITE="$f" && break
done
if [[ -z "$SITE" ]]; then
  echo "Nie znaleziono /etc/nginx/sites-available/netpunkt" >&2
  exit 1
fi

if grep -q 'location /functions/v1/' "$SITE"; then
  echo "OK: w $SITE jest już location /functions/v1/"
  if ! grep -q 'proxy_read_timeout 300s' "$SITE"; then
    echo "Uzupełniam proxy_read_timeout 300s (import afiliacji / długie edge)…"
    cp -a "$SITE" "${SITE}.bak.timeout.$(date +%Y%m%d%H%M%S)"
    python3 - "$SITE" <<'PY'
import sys
path = sys.argv[1]
text = open(path, encoding="utf-8").read()
needle = "        proxy_read_timeout 300s;"
if needle in text:
    sys.exit(0)
insert = (
    "        proxy_read_timeout 300s;\n"
    "        proxy_connect_timeout 30s;\n"
    "        proxy_send_timeout 300s;\n"
)
marker = "    location /functions/v1/ {"
idx = text.find(marker)
if idx < 0:
    sys.exit(0)
prox = text.find("proxy_pass", idx)
if prox < 0:
    sys.exit(0)
line_end = text.find("\n", prox)
text = text[: line_end + 1] + insert + text[line_end + 1 :]
open(path, "w", encoding="utf-8").write(text)
PY
  fi
else
  echo "Dodaję location /functions/v1/ do $SITE"
  cp -a "$SITE" "${SITE}.bak.$(date +%Y%m%d%H%M%S)"
  python3 - "$SITE" "$GATEWAY" <<'PY'
import sys
path, port = sys.argv[1], sys.argv[2]
  block = f"""
    location /functions/v1/ {{
        proxy_pass http://127.0.0.1:{port};
        proxy_http_version 1.1;
        proxy_read_timeout 300s;
        proxy_connect_timeout 30s;
        proxy_send_timeout 300s;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header Authorization $http_authorization;
        proxy_set_header apikey $http_apikey;
    }}
"""
text = open(path, encoding="utf-8").read()
if "location /functions/v1/" in text:
    sys.exit(0)
marker = "    location / {"
if marker not in text:
    marker = "location / {"
if marker not in text:
    print("Nie znaleziono bloku location / — edytuj nginx ręcznie (patrz deploy/nginx.conf)", file=sys.stderr)
    sys.exit(1)
text = text.replace(marker, block + "\n" + marker, 1)
open(path, "w", encoding="utf-8").write(text)
PY
fi

nginx -t
systemctl reload nginx
echo "nginx przeładowany."

if [[ -f /opt/netpunkt-src/deploy/stack/.env ]]; then
  set -a
  # shellcheck disable=SC1091
  source /opt/netpunkt-src/deploy/stack/.env
  set +a
  echo ""
  echo "=== Test API (powinien być JSON, nie HTML) ==="
  ORIGIN="${SITE_URL:-https://netpunkt.pl}"
  ORIGIN="${ORIGIN%/}"
  for TEST_URL in \
    "https://netpunkt.pl/functions/v1/public-financial-offers" \
    "https://netpunkt.pl/functions/v1/proxy-affiliate-products?action=sync"; do
    CODE=$(curl -sS -o /tmp/np-api-test.json -w '%{http_code}' \
      "$TEST_URL" \
      -H "Origin: ${ORIGIN}" \
      -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" \
      -X POST -H "Content-Type: application/json" \
      --data '{"action":"sync"}' 2>/dev/null || true)
    HEAD=$(head -c 80 /tmp/np-api-test.json 2>/dev/null || true)
    if [[ "$HEAD" == "<!"* || "$HEAD" == "<html"* ]]; then
      echo "BŁĄD: $TEST_URL zwraca HTML (SPA) — popraw location /functions/v1/ w nginx"
      echo "  HTTP $CODE, początek: $HEAD"
      exit 1
    fi
    echo "OK: $TEST_URL → HTTP $CODE (nie HTML), początek: ${HEAD:0:60}"
  done
fi