#!/usr/bin/env bash
# Instalator netpunkt na VPS (Ubuntu/Debian).
# Stawia bazę na tym samym serwerze, buduje stronę i podpina nginx.
#
#   sudo bash deploy/install-vps.sh netpunkt.pl
#   sudo ADMIN_EMAIL=admin@netpunkt.pl ADMIN_PASSWORD='twoje-haslo' bash deploy/install-vps.sh netpunkt.pl
#
# Certyfikat HTTPS jest próbowany przez certbot. Gdy DNS jeszcze nie wskazuje
# na ten serwer, strona zostaje na HTTP, a skrypt wypisuje polecenie do ponowienia.

set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash deploy/install-vps.sh twoja-domena.pl" >&2
  exit 1
fi

DOMAIN="${1:-}"
if [[ -z "$DOMAIN" ]]; then
  echo "Podaj domenę: sudo bash deploy/install-vps.sh netpunkt.pl" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK="$ROOT/deploy/stack"
APP_DIR="${NETPUNKT_APP_DIR:-/var/www/netpunkt.pl}"
NGINX_SITE="/etc/nginx/sites-available/netpunkt"
info() { printf '\033[0;32m[INFO]\033[0m %s\n' "$*"; }

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y docker.io docker-compose-v2 nginx curl ca-certificates xz-utils openssl

if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)'; then
  info "Instaluję Node.js 22."
  curl -fsSL "https://nodejs.org/dist/v22.23.4/node-v22.23.4-linux-x64.tar.xz" \
    | tar -xJ -C /usr/local --strip-components=1
fi

if command -v systemctl >/dev/null 2>&1; then
  systemctl enable --now docker
  systemctl enable --now nginx
else
  service docker start
  service nginx start
fi

export GATEWAY_PORT="${GATEWAY_PORT:-8000}"
export API_EXTERNAL_URL="http://${DOMAIN}"
export SITE_URL="http://${DOMAIN}"
export PUBLIC_ORIGIN="http://${DOMAIN}"
export ADMIN_EMAIL="${ADMIN_EMAIL:-admin@${DOMAIN}}"

info "Stawiam bazę i API na tym serwerze."
bash "$ROOT/deploy/install-database.sh" --no-frontend-env

# Gdy certyfikat już jest albo certbot go dostanie, przełączamy adres na HTTPS.
if command -v certbot >/dev/null 2>&1 || apt-get install -y certbot python3-certbot-nginx; then
  certbot --nginx --non-interactive --agree-tos --redirect \
    -d "$DOMAIN" -d "www.${DOMAIN}" --email "${ADMIN_EMAIL}" \
    && TLS_READY=1 || TLS_READY=0
else
  TLS_READY=0
fi

if [[ -f "/etc/letsencrypt/live/${DOMAIN}/fullchain.pem" ]]; then
  TLS_READY=1
fi

if [[ "${TLS_READY}" -eq 1 ]]; then
  info "Certyfikat jest na miejscu. Przestawiam API na https://${DOMAIN}"
  python3 - "$STACK/.env" "$DOMAIN" <<'PY'
import sys
path, domain = sys.argv[1], sys.argv[2]
https = f"https://{domain}"
updates = {
    "API_EXTERNAL_URL": https,
    "SITE_URL": https,
    "PUBLIC_ORIGIN": https,
}

def merge_allowed_origins(text: str, additions: list[str]) -> str:
    parts = [p.strip() for p in text.split(",") if p.strip()]
    seen = {p.rstrip("/") for p in parts}
    for a in additions:
        a = a.rstrip("/")
        if a and a not in seen:
            parts.append(a)
            seen.add(a)
    preview = "https://netpunkt-podglad.apps.grok.bot"
    if preview.rstrip("/") not in seen:
        parts.append(preview)
    return ",".join(parts)
lines = open(path, encoding="utf-8").read().splitlines()
seen = set()
out = []
allowed_val = None
for line in lines:
    key = line.split("=", 1)[0] if "=" in line else ""
    if key == "ALLOWED_ORIGINS" and "=" in line:
        allowed_val = line.split("=", 1)[1]
for line in lines:
    key = line.split("=", 1)[0] if "=" in line else ""
    if key in updates:
        out.append(f"{key}={updates[key]}")
        seen.add(key)
    elif key == "ALLOWED_ORIGINS":
        out.append(f"ALLOWED_ORIGINS={merge_allowed_origins(allowed_val or '', list(updates.values()))}")
        seen.add("ALLOWED_ORIGINS")
    else:
        out.append(line)
for key, value in updates.items():
    if key not in seen:
        out.append(f"{key}={value}")
if "ALLOWED_ORIGINS" not in seen:
    out.append(f"ALLOWED_ORIGINS={merge_allowed_origins('', list(updates.values()))}")
open(path, "w", encoding="utf-8").write("\n".join(out) + "\n")
PY
  docker compose --env-file "$STACK/.env" -f "$STACK/docker-compose.yml" up -d --force-recreate auth edge gateway
fi

set -a
# shellcheck disable=SC1090
source "$STACK/.env"
set +a

info "Buduję stronę z adresem API ${API_EXTERNAL_URL}"
cd "$ROOT"
export VITE_SUPABASE_URL="${API_EXTERNAL_URL}"
export VITE_SUPABASE_ANON_KEY="${ANON_KEY}"
npm ci
npm run build

mkdir -p "$APP_DIR"
rm -rf "${APP_DIR:?}/"*
cp -a dist/. "$APP_DIR/"
umask 077
node -e "
const fs=require('fs');
const path=process.argv[1];
const url=process.argv[2];
const key=process.argv[3];
if (url && key) fs.writeFileSync(path, JSON.stringify({ supabaseUrl: url, anonKey: key }));
" "$APP_DIR/netpunkt-client-config.json" "${API_EXTERNAL_URL}" "${ANON_KEY}"
chmod 644 "$APP_DIR/netpunkt-client-config.json"
umask 022
chown -R www-data:www-data "$APP_DIR"

python3 - "$NGINX_SITE" "$DOMAIN" "$APP_DIR" <<'PY'
import sys
path, domain, app_dir = sys.argv[1:]
config = f"""server {{
    listen 80;
    server_name {domain} www.{domain};

    root {app_dir};
    index index.html;
    client_max_body_size 20m;

    location /auth/v1/ {{
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header Authorization $http_authorization;
        proxy_set_header apikey $http_apikey;
    }}

    location /functions/v1/ {{
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_read_timeout 600s;
        proxy_connect_timeout 30s;
        proxy_send_timeout 600s;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header Authorization $http_authorization;
        proxy_set_header apikey $http_apikey;
    }}

    location = /public-client-config {{
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }}

    location /rest/v1/ {{
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header Authorization $http_authorization;
        proxy_set_header apikey $http_apikey;
    }}

    location / {{
        try_files $uri $uri/ /index.html;
    }}
}}
"""
open(path, "w", encoding="utf-8").write(config)
PY

ln -sf "$NGINX_SITE" /etc/nginx/sites-enabled/netpunkt
rm -f /etc/nginx/sites-enabled/default
nginx -t
if command -v systemctl >/dev/null 2>&1; then
  systemctl reload nginx
else
  service nginx reload
fi

if [[ "${TLS_READY}" -eq 1 ]]; then
  PUBLIC_URL="https://${DOMAIN}"
else
  PUBLIC_URL="http://${DOMAIN}"
  info "HTTPS nie jest jeszcze włączone. Gdy DNS wskazuje na ten serwer, uruchom: certbot --nginx -d ${DOMAIN} -d www.${DOMAIN}"
  info "Potem uruchom ten instalator jeszcze raz, żeby przebudować stronę z adresem https."
fi

SRC_MIRROR="${NETPUNKT_SRC_DIR:-/opt/netpunkt-src}"
info "Kopiuję kod do ${SRC_MIRROR} (źródło aktualizacji z GitHub)."
mkdir -p "$SRC_MIRROR"
rsync -a --delete \
  --exclude node_modules \
  --exclude dist \
  --exclude .git \
  --exclude 'deploy/stack/db-data' \
  "$ROOT/" "$SRC_MIRROR/"
chmod +x "$SRC_MIRROR/deploy/update-vps.sh"
chmod +x "$SRC_MIRROR/deploy/deployment-watcher.sh"

if [[ -d "$ROOT/deploy/systemd" ]]; then
  cp "$ROOT/deploy/systemd/netpunkt-update.service" /etc/systemd/system/
  cp "$ROOT/deploy/systemd/netpunkt-update.timer" /etc/systemd/system/
  cp "$ROOT/deploy/systemd/netpunkt-deployment-watcher.service" /etc/systemd/system/
  if command -v systemctl >/dev/null 2>&1; then
    systemctl daemon-reload
    systemctl enable netpunkt-update.timer
    systemctl start netpunkt-update.timer
    systemctl enable netpunkt-deployment-watcher.service
    systemctl restart netpunkt-deployment-watcher.service
    info "Włączono timer: codziennie pobiera main z GitHub (bash deploy/update-vps.sh)."
    info "Watcher: aktualizacje z panelu admina (netpunkt-deployment-watcher.service)."
    info "Ręcznie: sudo NETPUNKT_GIT_BRANCH=main bash ${SRC_MIRROR}/deploy/update-vps.sh"
  fi
fi

mkdir -p /etc/netpunkt
cat > /etc/netpunkt/update.env <<EOF
NETPUNKT_REPO_URL=${NETPUNKT_REPO_URL:-https://github.com/kamykk1/netpunkt.pl.git}
NETPUNKT_GIT_BRANCH=${NETPUNKT_GIT_BRANCH:-main}
NETPUNKT_APP_DIR=${APP_DIR}
NETPUNKT_SRC_DIR=${SRC_MIRROR}
NETPUNKT_LEGACY_APP_DIR=/var/www/netpunkt
EOF
chmod 644 /etc/netpunkt/update.env

echo ""
info "Instalacja zakończona."
echo "  Strona: ${PUBLIC_URL}"
echo "  Panel:  ${PUBLIC_URL}/AdminPanel"
echo "  Login:  ${ADMIN_EMAIL}"
echo "  Hasło:  zapisane w ${STACK}/credentials.txt"
echo "  Aktualizacje: timer netpunkt-update.timer (merge do main na GitHubie → VPS pobiera sam)"
echo ""
bash "$ROOT/deploy/print-vite-env.sh" 2>/dev/null || true
