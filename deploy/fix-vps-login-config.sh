#!/usr/bin/env bash
# Naprawa logowania: netpunkt-client-config.json + diagnostyka API/CORS.
# Uruchom na VPS jako root:
#   bash /opt/netpunkt-src/deploy/fix-vps-login-config.sh
set -euo pipefail
SRC_DIR="${NETPUNKT_SRC_DIR:-/opt/netpunkt-src}"
ENV_FILE="$SRC_DIR/deploy/stack/.env"
[[ -f "$ENV_FILE" ]] || { echo "Brak $ENV_FILE" >&2; exit 1; }
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

# Przeglądarka jest na HTTPS — API w bundlu i config musi być https (nie http://).
API_URL="${API_EXTERNAL_URL}"
if [[ "$API_URL" == http://netpunkt.pl* ]] || [[ "$API_URL" == http://www.netpunkt.pl* ]]; then
  API_URL="https://${API_URL#http://}"
  echo "UWAGA: API_EXTERNAL_URL w .env to HTTP — używam $API_URL w netpunkt-client-config.json"
  echo "       Zalecane: nano $ENV_FILE → API_EXTERNAL_URL=$API_URL i SITE_URL=$API_URL"
fi

write_cfg() {
  local dir="$1"
  [[ -d "$dir" ]] || return 0
  umask 077
  node -e "
const fs=require('fs');
fs.writeFileSync(process.argv[1], JSON.stringify({
  supabaseUrl: process.argv[2],
  anonKey: process.argv[3],
}));
" "$dir/netpunkt-client-config.json" "${API_URL}" "${ANON_KEY}"
  chmod 644 "$dir/netpunkt-client-config.json"
  chown www-data:www-data "$dir/netpunkt-client-config.json"
  echo "OK: $dir/netpunkt-client-config.json"
}

NGINX_ROOT="$(nginx -T 2>/dev/null | awk '
  /server_name netpunkt.pl/ { in_site=1 }
  in_site && /^\s*root\s+/ { gsub(/;/,"",$2); print $2; exit }
' || true)"

write_cfg "${NETPUNKT_APP_DIR:-/var/www/netpunkt.pl}"
[[ -n "$NGINX_ROOT" && "$NGINX_ROOT" != "${NETPUNKT_APP_DIR:-/var/www/netpunkt.pl}" ]] && write_cfg "$NGINX_ROOT"

echo ""
echo "=== Diagnostyka logowania ==="
if curl -sf "http://127.0.0.1:${GATEWAY_PORT:-8000}/auth/v1/health" >/dev/null; then
  echo "OK: gateway localhost auth health"
else
  echo "BŁĄD: brak odpowiedzi na http://127.0.0.1:${GATEWAY_PORT:-8000}/auth/v1/health — docker compose ps / restart"
fi

HEALTH_H="$(curl -sS -o /tmp/np-health.txt -w '%{http_code}' "https://netpunkt.pl/auth/v1/health" || true)"
BODY_H="$(head -c 120 /tmp/np-health.txt 2>/dev/null || true)"
if [[ "$HEALTH_H" == "200" ]] && [[ "$BODY_H" == *"GoTrue"* || "$BODY_H" == *"version"* ]]; then
  echo "OK: https://netpunkt.pl/auth/v1/health → $HEALTH_H"
else
  echo "BŁĄD: https://netpunkt.pl/auth/v1/health → HTTP $HEALTH_H (body: $BODY_H)"
  echo "      W bloku SSL nginx brakuje proxy /auth/v1/ — skopiuj location z deploy/nginx.conf i: nginx -t && systemctl reload nginx"
fi

echo "Config publiczny:"
curl -sS "https://netpunkt.pl/netpunkt-client-config.json" | head -c 120 || true
echo ""

OFFERS_H=$(curl -sS -o /tmp/np-offers.txt -w '%{http_code}' \
  "https://netpunkt.pl/functions/v1/public-financial-offers" \
  -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" 2>/dev/null || true)
OFFERS_B=$(head -c 60 /tmp/np-offers.txt 2>/dev/null || true)
if [[ "$OFFERS_H" == "200" && "$OFFERS_B" == *"categories"* ]]; then
  echo "OK: public-financial-offers → JSON (Centrum finansowe może wołać API)"
else
  echo "BŁĄD: public-financial-offers → HTTP $OFFERS_H (początek: $OFFERS_B)"
  echo "      Uruchom: bash $SRC_DIR/deploy/fix-vps-nginx-api-proxy.sh"
fi