#!/usr/bin/env bash
# Szybka kontrola API po wdrożeniu (uruchom na VPS jako root).
set -euo pipefail

STACK="${NETPUNKT_STACK_DIR:-/opt/netpunkt-src/deploy/stack}"
ENV_FILE="$STACK/.env"
fail=0

info() { printf '▸ %s\n' "$*"; }
ok() { printf '✓ %s\n' "$*"; }
warn() { printf '! %s\n' "$*"; }

[[ -f "$ENV_FILE" ]] || { echo "Brak $ENV_FILE" >&2; exit 1; }
set -a && source "$ENV_FILE" && set +a
ORIGIN="${SITE_URL:-https://netpunkt.pl}"
ORIGIN="${ORIGIN%/}"

info "Kontenery"
docker ps --format '{{.Names}} {{.Status}}' | grep netpunkt || true

for port in 9000 8000; do
  if ss -ltnp 2>/dev/null | grep -q ":${port} "; then ok "Port ${port} nasłuchuje"; else warn "Brak nasłuchu :${port}"; fail=1; fi
done

CODE=$(curl -sS -o /tmp/np-verify.json -w '%{http_code}' \
  "http://127.0.0.1:${GATEWAY_PORT:-8000}/functions/v1/public-financial-offers" \
  -H "Origin: ${ORIGIN}" -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" || echo 000)
if [[ "$CODE" == "200" ]] && grep -q '"categories"' /tmp/np-verify.json 2>/dev/null; then
  ok "public-financial-offers przez gateway: HTTP $CODE (JSON)"
else
  warn "public-financial-offers: HTTP $CODE"
  head -c 120 /tmp/np-verify.json 2>/dev/null || true
  echo
  fail=1
fi

AUTH=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:${GATEWAY_PORT:-8000}/auth/v1/health" || echo 000)
[[ "$AUTH" == "200" ]] && ok "auth health: HTTP $AUTH" || { warn "auth health: HTTP $AUTH"; fail=1; }

HEAD=$(git -C /opt/netpunkt-src rev-parse --short HEAD 2>/dev/null || echo "?")
BR=$(git -C /opt/netpunkt-src branch --show-current 2>/dev/null || echo "?")
info "Git: $BR @ $HEAD"

if [[ -f /var/www/netpunkt.pl/index.html ]]; then ok "Frontend: /var/www/netpunkt.pl/index.html"; else warn "Brak /var/www/netpunkt.pl/index.html"; fi
if [[ -d /var/www/netpunkt ]] && [[ -f /var/www/netpunkt/index.html ]]; then
  info "Legacy www: /var/www/netpunkt (nginx root może wskazywać tutaj)"
fi

exit "$fail"
