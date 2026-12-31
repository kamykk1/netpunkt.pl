#!/usr/bin/env bash
# Smoke lokalnego SMTP (Postfix / relay) — przed kampaniami i welcome bez Resend.
#
#   sudo bash /opt/netpunkt-src/deploy/verify-smtp-outbound-vps.sh
#   sudo SEND_TEST=1 TEST_EMAIL=twoj@email.pl bash ...     # test wysyłki (env PO sudo!)
#   sudo bash ... --test-email twoj@email.pl             # to samo, bez pułapki env
#
set -euo pipefail

TEST_EMAIL_ARG=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --test-email)
      shift
      TEST_EMAIL_ARG="${1:-}"
      shift || true
      ;;
    -h|--help)
      sed -n '2,6p' "$0"
      exit 0
      ;;
    *)
      echo "Nieznany argument: $1 (użyj --test-email)" >&2
      exit 2
      ;;
  esac
done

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

test_to="${TEST_EMAIL_ARG:-${TEST_EMAIL:-}}"
send_test="${SEND_TEST:-0}"
[[ -n "$TEST_EMAIL_ARG" ]] && send_test=1

if [[ "$send_test" == "1" && -n "${test_to// }" ]]; then
  if command -v mail >/dev/null 2>&1; then
    mail_from="${from_email:-}"
    [[ -z "${mail_from// }" ]] && mail_from="noreply@netpunkt.pl"
    if ! echo "Test SMTP netpunkt $(date -Is)" | mail -r "$mail_from" -s "netpunkt SMTP test" "$test_to"; then
      warn "mail(1) nie wysłał wiadomości na $test_to"
    else
      ok "Wysłano test z -r $mail_from na $test_to — journalctl -u postfix -n 15 | grep -iE 'gmail|status='"
      if [[ "$test_to" == *@gmail.com ]] || [[ "$test_to" == *@googlemail.com ]]; then
        info "Gmail bounce 5.7.26 (SPF/DKIM)? configure-postfix-outbound-domain-vps.sh + verify-spf-dkim-dns-vps.sh"
      fi
    fi
  else
    warn "Brak mail(1) — apt install mailutils; lub: sudo bash $0 --test-email adres"
  fi
elif [[ "$send_test" == "1" && -z "${test_to// }" ]]; then
  warn "SEND_TEST=1 bez TEST_EMAIL — użyj: sudo bash $0 --test-email twoj@gmail.com"
elif [[ -n "${TEST_EMAIL:-}" && "${SEND_TEST:-0}" != "1" ]]; then
  info "TEST_EMAIL ustawione, ale SEND_TEST≠1 — test pominięty. Użyj: sudo bash $0 --test-email ${TEST_EMAIL}"
fi

if [[ "$FAIL" -ne 0 ]]; then
  echo "Patrz deploy/install-postfix-local-mta-vps.sh i deploy/docs/SMTP-DNS-VPS.md" >&2
  exit 1
fi

echo "SMTP gotowy do użycia przez GoTrue i edge (kampanie / welcome)."