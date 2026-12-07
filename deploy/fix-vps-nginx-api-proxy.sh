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
  CODE=$(curl -sS -o /tmp/np-offers.json -w '%{http_code}' \
    "https://netpunkt.pl/functions/v1/public-financial-offers" \
    -H "Origin: ${ORIGIN}" \
    -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" || true)
  HEAD=$(head -c 80 /tmp/np-offers.json 2>/dev/null || true)
  if [[ "$CODE" == "200" && "$HEAD" == *"categories"* ]]; then
    echo "OK: public-financial-offers HTTP $CODE (JSON)"
  else
    echo "UWAGA: HTTP $CODE, początek: $HEAD"
    echo "Jeśli nadal <!doctype html> — sprawdź certbot/duplikat server{} w nginx -T"
    echo "Jeśli nginx 404 z Server: nginx na :8000 — uruchom: bash deploy/fix-vps-edge-functions.sh"
  fi
fi