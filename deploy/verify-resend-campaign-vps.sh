#!/usr/bin/env bash
# Sprawdza kanał wysyłki kampanii / maili powitalnych: Resend **lub** SMTP serwera.
#
#   sudo bash /opt/netpunkt-src/deploy/verify-resend-campaign-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_ENV="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
FAIL=0
OUTBOUND=0

warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }
info() { echo "INFO: $*"; }

read_env_val() {
  local file="$1" key="$2"
  [[ -f "$file" ]] || return
  grep -E "^${key}=" "$file" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"' | tr -d "'"
}

key_file="$(read_env_val "$STACK_ENV" RESEND_API_KEY)"
smtp_host="$(read_env_val "$STACK_ENV" SMTP_HOST)"
[[ -z "${smtp_host// }" ]] && smtp_host="localhost"

if [[ ${#key_file} -ge 8 ]]; then
  ok "RESEND_API_KEY w $STACK_ENV"
  OUTBOUND=1
else
  info "Brak RESEND_API_KEY — możesz użyć SMTP serwera zamiast Resend"
fi

if [[ -n "${smtp_host// }" ]]; then
  ok "SMTP_HOST w $STACK_ENV: ${smtp_host}"
  OUTBOUND=1
else
  warn "Brak SMTP_HOST"
fi

edge_smtp=""
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' 2>/dev/null | grep -qx netpunkt-edge; then
  edge_env="$(docker inspect netpunkt-edge --format '{{range .Config.Env}}{{println .}}{{end}}' 2>/dev/null || true)"
  edge_key="$(printf '%s\n' "$edge_env" | grep '^RESEND_API_KEY=' | cut -d= -f2- || true)"
  edge_smtp="$(printf '%s\n' "$edge_env" | grep '^SMTP_HOST=' | cut -d= -f2- || true)"
  if [[ ${#edge_key} -ge 8 ]]; then
    ok "Kontener netpunkt-edge: RESEND_API_KEY"
    OUTBOUND=1
  fi
  if [[ -n "${edge_smtp// }" ]]; then
    ok "Kontener netpunkt-edge: SMTP_HOST=${edge_smtp}"
    OUTBOUND=1
  fi
fi

if [[ "$OUTBOUND" -eq 1 && ${#key_file} -lt 8 && -z "${edge_smtp// }" && -z "${smtp_host// }" ]]; then
  warn "Edge bez SMTP_HOST w docker inspect — update-vps.sh po SMTP_HOST w .env"
fi

if command -v nc >/dev/null 2>&1 && [[ -z "${edge_smtp// }" || "${smtp_host}" == "localhost" || "${smtp_host}" == "127.0.0.1" ]]; then
  if nc -z -w 2 127.0.0.1 25 2>/dev/null; then
    ok "Postfix nasłuchuje 127.0.0.1:25 (lokalny SMTP)"
    OUTBOUND=1
  fi
fi

from_file="$(read_env_val "$STACK_ENV" CAMPAIGN_FROM_EMAIL)"
if [[ -n "${from_file// }" ]]; then
  ok "CAMPAIGN_FROM_EMAIL: ${from_file}"
else
  info "CAMPAIGN_FROM_EMAIL opcjonalny (domyślnie ADMIN_EMAIL / noreply@netpunkt.pl)"
fi

if [[ "$OUTBOUND" -eq 0 ]]; then
  warn "Ustaw RESEND_API_KEY albo SMTP (host w .env) — patrz deploy/stack/email-outbound.env.example"
fi

if [[ "$FAIL" -ne 0 ]]; then
  echo "Kampanie trafią do outbox bez realnej wysyłki." >&2
  exit 1
fi

if [[ ${#key_file} -ge 8 ]]; then
  echo "Wysyłka przez Resend — test: Admin → Kampanie e-mail (szkic + Wyślij)."
else
  echo "Wysyłka przez SMTP (${smtp_host}) — upewnij się, że Postfix/relay akceptuje nadawcę i SPF/DKIM."
fi