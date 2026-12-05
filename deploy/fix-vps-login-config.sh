#!/usr/bin/env bash
# Szybka naprawa logowania na netpunkt.pl — bez pełnego update (gdy brak klucza anon w przeglądarce).
# Uruchom na VPS jako root:
#   bash /opt/netpunkt-src/deploy/fix-vps-login-config.sh
set -euo pipefail
SRC_DIR="${NETPUNKT_SRC_DIR:-/opt/netpunkt-src}"
APP_DIR="${NETPUNKT_APP_DIR:-/var/www/netpunkt.pl}"
ENV_FILE="$SRC_DIR/deploy/stack/.env"
[[ -f "$ENV_FILE" ]] || { echo "Brak $ENV_FILE" >&2; exit 1; }
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
umask 077
node -e "
const fs=require('fs');
fs.writeFileSync(process.argv[1], JSON.stringify({
  supabaseUrl: process.argv[2],
  anonKey: process.argv[3],
}));
" "$APP_DIR/netpunkt-client-config.json" "${API_EXTERNAL_URL}" "${ANON_KEY}"
chmod 644 "$APP_DIR/netpunkt-client-config.json"
chown www-data:www-data "$APP_DIR/netpunkt-client-config.json"
echo "OK: $APP_DIR/netpunkt-client-config.json"
echo "Sprawdź: curl -s ${SITE_URL:-$API_EXTERNAL_URL}/netpunkt-client-config.json | head -c 80"