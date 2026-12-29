#!/usr/bin/env bash
# Smoke: edge send-welcome-email (wymagane) + Resend (opcjonalne do włączenia wysyłki).
#
#   sudo bash /opt/netpunkt-src/deploy/verify-transactional-email-vps.sh
#   REQUIRE_RESEND=1 ...  — exit 1 gdy brak RESEND_API_KEY
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BASE_URL="${BASE_URL:-https://netpunkt.pl}"
BASE_URL="${BASE_URL%/}"
FAIL=0

warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }
info() { echo "INFO: $*"; }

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
  if [[ "${REQUIRE_RESEND:-0}" == "1" ]]; then
    warn "Brak RESEND_API_KEY — dopisz do deploy/stack/.env (email-resend.env.example) i update-vps.sh"
  else
    info "Brak RESEND_API_KEY — edge OK, ale maile nie wyjdą na zewnątrz do czasu konfiguracji"
  fi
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
  -H "Content-Type: domain/json" \
  -H "Origin: $BASE_URL" \
  -d '{}' || echo "000")"
# Napraw typo - should be application/json