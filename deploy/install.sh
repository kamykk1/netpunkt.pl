#!/bin/bash
# ============================================================
#  netpunkt.pl — deployment script
#  Usage:  sudo bash install.sh
#          sudo bash install.sh --update   (update only app files)
# ============================================================
set -e

DOMAIN="netpunkt.pl"
APP_DIR="${NETPUNKT_APP_DIR:-/var/www/netpunkt.pl}"
NGINX_AVAILABLE="/etc/nginx/sites-available/netpunkt"
NGINX_ENABLED="/etc/nginx/sites-enabled/netpunkt"
UPDATE_ONLY=false

[[ "$1" == "--update" ]] && UPDATE_ONLY=true

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
info()    { echo -e "${GREEN}[INFO]${NC} $*"; }
warning() { echo -e "${YELLOW}[WARN]${NC} $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*"; exit 1; }

# ── Root check ──────────────────────────────────────────────
[[ "$EUID" -ne 0 ]] && error "Run as root: sudo bash install.sh"

info "=== netpunkt.pl deployment ==="

# ── Install dependencies ─────────────────────────────────────
if ! $UPDATE_ONLY; then
  info "Updating package list..."
  apt-get update -qq

  if ! command -v nginx &>/dev/null; then
    info "Installing nginx..."
    apt-get install -y nginx
  fi

  if ! command -v certbot &>/dev/null; then
    info "Installing certbot..."
    apt-get install -y certbot python3-certbot-nginx
  fi
fi

# ── Deploy application files ─────────────────────────────────
info "Deploying application files to $APP_DIR ..."
mkdir -p "$APP_DIR"
cp -r dist/* "$APP_DIR/"
chown -R www-data:www-data "$APP_DIR"
chmod -R 755 "$APP_DIR"
info "Files deployed."

if $UPDATE_ONLY; then
  nginx -t && systemctl reload nginx
  info "=== Update complete! ==="
  exit 0
fi

# ── Configure nginx ───────────────────────────────────────────
info "Configuring nginx..."

# First install without SSL (HTTP only) so certbot can do ACME challenge
cat > "$NGINX_AVAILABLE" <<'NGINX'
server {
    listen 80;
    server_name netpunkt.pl www.netpunkt.pl;

    root /var/www/netpunkt.pl;
    index index.html;

    location /.well-known/acme-challenge/ { root /var/www/html; }

    location / { try_files $uri $uri/ /index.html; }
}
NGINX

ln -sf "$NGINX_AVAILABLE" "$NGINX_ENABLED"

# Remove default site
[[ -f /etc/nginx/sites-enabled/default ]] && rm /etc/nginx/sites-enabled/default

nginx -t
systemctl enable nginx
systemctl restart nginx
info "nginx running (HTTP)."

# ── Obtain SSL certificate ────────────────────────────────────
info "Obtaining SSL certificate for $DOMAIN ..."
certbot --nginx \
  --non-interactive \
  --agree-tos \
  --redirect \
  -d "$DOMAIN" \
  -d "www.$DOMAIN" \
  --email "admin@$DOMAIN" \
  || warning "certbot failed — check DNS first, then run: certbot --nginx -d $DOMAIN -d www.$DOMAIN"

# ── Install full nginx config with SSL & security headers ─────
info "Installing production nginx config..."
cp deploy/nginx.conf "$NGINX_AVAILABLE"
nginx -t && systemctl reload nginx

# ── Auto-renew SSL ────────────────────────────────────────────
if ! crontab -l 2>/dev/null | grep -q "certbot renew"; then
  (crontab -l 2>/dev/null; echo "0 3 * * * certbot renew --quiet && systemctl reload nginx") | crontab -
  info "Auto-renew cron installed."
fi

echo ""
info "=== Deployment complete! ==="
echo ""
echo "  Site:    https://$DOMAIN"
echo "  Files:   $APP_DIR"
echo "  Nginx:   $NGINX_AVAILABLE"
echo ""
echo "  To update the app later:"
echo "    npm run build && sudo bash deploy/install.sh --update"
echo ""
