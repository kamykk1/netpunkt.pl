#!/usr/bin/env bash
# Sprawdza, czy kontener edge ma RESEND_API_KEY (kampanie e-mail).
#
#   sudo bash /opt/netpunkt-src/deploy/verify-resend-campaign-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_ENV="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
FAIL=0

warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }

read_env_val() {
  local file="$1" key="$2"
  [[ -f "$file" ]] || return
  grep -E "^${key}=" "$file" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"' | tr -d "'"
}

key_file="$(read_env_val "$STACK_ENV" RESEND_API_KEY)"
if [[ ${#key_file} -ge 8 ]]; then
  ok "RESEND_API_KEY w $STACK_ENV"
else
  warn "Brak RESEND_API_KEY w $STACK_ENV — patrz deploy/stack/email-resend.env.example"
fi

if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' 2>/dev/null | grep -qx netpunkt-edge; then
  edge_key="$(docker inspect netpunkt-edge --format '{{range .Config.Env}}{{println .}}{{end}}' 2>/dev/null | grep '^RESEND_API_KEY=' | cut -d= -f2- || true)"
  if [[ ${#edge_key} -ge 8 ]]; then
    ok "Kontener netpunkt-edge: RESEND_API_KEY ustawiony"
  else
    warn "Edge bez RESEND_API_KEY — dodaj do .env i update-vps.sh"
  fi
fi

from_file="$(read_env_val "$STACK_ENV" CAMPAIGN_FROM_EMAIL)"
if [[ -n "${from_file// }" ]]; then
  ok "CAMPAIGN_FROM_EMAIL: ${from_file}"
else
  echo "INFO: CAMPAIGN_FROM_EMAIL opcjonalny (domyślnie SMTP admin / noreply@netpunkt.pl)"
fi

if [[ "$FAIL" -ne 0 ]]; then
  echo "Kampanie będą zapisywane w outbox bez realnej wysyłki." >&2
  exit 1
fi

echo "Resend gotowy — test: panel Admin → Kampanie e-mail (szkic + Wyślij)."
