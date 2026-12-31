#!/usr/bin/env bash
# Smoke lokalnego SMTP (Postfix / relay) — przed kampaniami i welcome bez Resend.
#
#   sudo bash /opt/netpunkt-src/deploy/verify-smtp-outbound-vps.sh
#   SEND_TEST=1 TEST_EMAIL=twoj@email.pl sudo bash ...  # opcjonalny test wysyłki
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_ENV="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
FAIL=0

warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }
info() { echo "INFO: $*"; }

read_env_val() {
  local file="$1" key="$2"
  [[ -f "$file" ]] || return
  grep -E "^${key}=" "$file" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"' | tr -d "'"
}

smtp_host="$(read_env_val "$STACK_ENV" SMTP_HOST)"
[[ -z "${smtp_host// }" ]] && smtp_host="127.0.0.1"
smtp_port="$(read_env_val "$STACK_ENV" SMTP_PORT)"
[[ -z "${smtp_port// }" ]] && smtp_port="25"
from_email="$(read_env_val "$STACK_ENV" ADMIN_EMAIL)"
[[ -z "${from_email// }" ]] && from_email="$(read_env_val "$STACK_ENV" CAMPAIGN_FROM_EMAIL)"

if command -v postconf >/dev/null 2>&1; then
  ifaces="$(postconf -h inet_interfaces 2>/dev/null || true)"
  if [[ "$ifaces" == "loopback-only" ]]; then
    ok "Postfix inet_interfaces=loopback-only"
  elif [[ -n "$ifaces" ]]; then
    info "Postfix inet_interfaces=$ifaces (zalecane loopback-only na VPS)"
  fi
else
  info "Brak postconf — pomijam check Postfix"
fi

if command -v nc >/dev/null 2>&1; then
  if nc -z -w 3 "$smtp_host" "$smtp_port" 2>/dev/null; then
    ok "Port SMTP $smtp_host:$smtp_port otwarty"
  else
    warn "Brak połączenia z $smtp_host:$smtp_port (Postfix? SMTP_HOST w .env?)"
  fi
elif bash -c "echo >/dev/tcp/$smtp_host/$smtp_port" 2>/dev/null; then
  ok "Port SMTP $smtp_host:$smtp_port otwarty"
else
  warn "Nie można sprawdzić portu $smtp_host:$smtp_port"
fi

if [[ -n "${from_email// }" ]]; then
  ok "Nadawca z .env: $from_email"
else
  warn "Ustaw ADMIN_EMAIL lub CAMPAIGN_FROM_EMAIL w deploy/stack/.env"
fi

if [[ "$smtp_host" == "127.0.0.1" || "$smtp_host" == "localhost" ]] && [[ "$smtp_port" == "587" ]]; then
  warn "Lokalny Postfix używa portu 25 — ustaw SMTP_PORT=25 w deploy/stack/.env (587 daje „Connection closed unexpectedly” na edge)"
fi

edge_smtp=""
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' 2>/dev/null | grep -qx netpunkt-edge; then
  edge_smtp="$(docker inspect netpunkt-edge --format '{{range .Config.Env}}{{println .}}{{end}}' 2>/dev/null \
    | grep '^SMTP_HOST=' | cut -d= -f2- || true)"
  if [[ -n "${edge_smtp// }" ]]; then
    ok "netpunkt-edge: SMTP_HOST=$edge_smtp"
  else
    warn "Edge bez SMTP_HOST — update-vps.sh po zmianie .env"
  fi
fi

if [[ "${SEND_TEST:-0}" == "1" && -n "${TEST_EMAIL:-}" ]]; then
  if command -v mail >/dev/null 2>&1; then
    echo "Test SMTP netpunkt $(date -Is)" | mail -s "netpunkt SMTP test" "$TEST_EMAIL" || warn "mail(1) nie wysłał wiadomości"
    ok "Wysłano test na $TEST_EMAIL (sprawdź skrzynkę i spam)"
  else
    warn "Brak mail(1) — zainstaluj mailutils lub użyj testu rejestracji w aplikacji"
  fi
fi

if [[ "$FAIL" -ne 0 ]]; then
  echo "Patrz deploy/install-postfix-local-mta-vps.sh i deploy/docs/SMTP-DNS-VPS.md" >&2
  exit 1
fi

echo "SMTP gotowy do użycia przez GoTrue i edge (kampanie / welcome)."