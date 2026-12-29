#!/usr/bin/env bash
# Smoke: edge send-welcome-email (wymagane) + Resend lub SMTP (wysyłka).
#
#   sudo bash /opt/netpunkt-src/deploy/verify-transactional-email-vps.sh
#   REQUIRE_OUTBOUND=1 ...  — exit 1 gdy brak RESEND i SMTP na edge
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

echo "=== Kanał wysyłki (Resend lub SMTP) ==="
if bash "$ROOT/deploy/verify-resend-campaign-vps.sh"; then
  ok "Wysyłka skonfigurowana (Resend lub SMTP)"
  if [[ -x "$ROOT/deploy/verify-smtp-outbound-vps.sh" ]]; then
    bash "$ROOT/deploy/verify-smtp-outbound-vps.sh" || info "Szczegóły SMTP — verify-smtp-outbound-vps.sh"
  fi
else
  if [[ "${REQUIRE_OUTBOUND:-${REQUIRE_RESEND:-0}}" == "1" ]]; then
    warn "Brak RESEND_API_KEY i SMTP — patrz deploy/stack/email-outbound.env.example"
  else
    info "Brak kanału wysyłki — edge OK, ale maile nie wyjdą do czasu Resend lub SMTP"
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
  echo "Transactional e-mail — napraw błędy edge powyżej; wysyłka: email-outbound.env.example." >&2
  exit 1
fi

if [[ "${REQUIRE_OUTBOUND:-${REQUIRE_RESEND:-0}}" != "1" ]]; then
  echo "Edge gotowy. Włącz wysyłkę: RESEND_API_KEY lub SMTP_HOST w deploy/stack/.env + update-vps.sh."
else
  echo "Kanał wysyłki (Resend lub SMTP) gotowy dla welcome i kampanii."
fi