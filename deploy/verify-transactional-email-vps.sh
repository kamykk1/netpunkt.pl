#!/usr/bin/env bash
# Smoke: Resend + funkcja edge send-welcome-email (maile powitalne / reklamodawca).
#
#   sudo bash /opt/netpunkt-src/deploy/verify-transactional-email-vps.sh
#   BASE_URL=https://netpunkt.pl bash deploy/verify-transactional-email-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BASE_URL="${BASE_URL:-https://netpunkt.pl}"
BASE_URL="${BASE_URL%/}"
FAIL=0

warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }

FUNC_SRC="$ROOT/supabase/functions/send-welcome-email/index.ts"
if [[ -f "$FUNC_SRC" ]]; then
  ok "repo: send-welcome-email"
else
  warn "Brak $FUNC_SRC — zrób vps-git-sync main"
fi

echo "=== Resend (kampanie + transactional) ==="
if bash "$ROOT/deploy/verify-resend-campaign-vps.sh"; then
  ok "Resend skonfigurowany"
else
  warn "Brak RESEND_API_KEY — maile powitalne i kampanie trafią tylko do outbox / nie wyślą się"
fi

echo "=== Edge route send-welcome-email ==="
opts_code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 \
  -X OPTIONS "$BASE_URL/functions/v1/send-welcome-email" \
  -H "Origin: $BASE_URL" || echo "000")"
if [[ "$opts_code" == "204" || "$opts_code" == "200" ]]; then
  ok "OPTIONS send-welcome-email → $opts_code"
else
  warn "OPTIONS send-welcome-email → $opts_code (oczekiwano 204; update-vps + fix-vps-edge-functions)"
fi

post_code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 \
  -X POST "$BASE_URL/functions/v1/send-welcome-email" \
  -H "Content-Type: application/json" \
  -H "Origin: $BASE_URL" \
  -d '{}' || echo "000")"
if [[ "$post_code" == "401" ]]; then
  ok "POST bez JWT → 401 (funkcja żyje, wymaga logowania)"
elif [[ "$post_code" == "404" ]]; then
  warn "POST → 404 — brak funkcji na bramce edge"
else
  warn "POST bez JWT → $post_code (oczekiwano 401)"
fi

if [[ "$FAIL" -ne 0 ]]; then
  echo "Transactional e-mail — napraw uwagi powyżej; patrz deploy/POST_DEPLOY_CHECKLIST.md (kampanie)." >&2
  exit 1
fi

echo "Maile powitalne (welcome / welcome_advertiser) mogą korzystać z Resend po rejestracji w aplikacji."