#!/usr/bin/env bash
# Kopiuje bieżący build z NETPUNKT_APP_DIR do katalogu root w nginx (np. /var/www/netpunkt).
# Użycie: sudo bash deploy/sync-nginx-www-root.sh
set -euo pipefail

SRC_APP="${NETPUNKT_APP_DIR:-/var/www/netpunkt.pl}"
NGINX_ROOT="${NETPUNKT_NGINX_ROOT:-}"

if [[ -z "$NGINX_ROOT" ]]; then
  NGINX_ROOT="$(nginx -T 2>/dev/null | awk '
    /server_name netpunkt.pl/ { in_site=1 }
    in_site && /^\s*root\s+/ { gsub(/;/,"",$2); print $2; exit }
  ')" || true
fi

if [[ -z "$NGINX_ROOT" ]]; then
  echo "Nie wykryto root nginx dla netpunkt.pl. Ustaw NETPUNKT_NGINX_ROOT=/var/www/netpunkt" >&2
  exit 1
fi

if [[ ! -f "$SRC_APP/index.html" ]]; then
  echo "Brak buildu w $SRC_APP — najpierw npm run build i cp dist." >&2
  exit 1
fi

if [[ "$SRC_APP" == "$NGINX_ROOT" ]]; then
  echo "APP_DIR i nginx root to ten sam katalog: $NGINX_ROOT"
  exit 0
fi

echo "Kopiuję $SRC_APP -> $NGINX_ROOT"
rm -rf "${NGINX_ROOT:?}/"*
cp -a "$SRC_APP/." "$NGINX_ROOT/"
chown -R www-data:www-data "$NGINX_ROOT"
chmod -R 755 "$NGINX_ROOT"
echo "OK. Sprawdź: curl -sS https://netpunkt.pl/ | grep -oE 'assets/index-[^\"]+\\.js'"