#!/usr/bin/env bash
# Faza H — sklep marketplace + SMTP/DKIM + smoke po ustabilizowanej wysyłce (VPS).
#
#   sudo bash /opt/netpunkt-src/deploy/vps-git-sync.sh main
#   sudo bash /opt/netpunkt-src/deploy/update-vps.sh
#   sudo bash /opt/netpunkt-src/deploy/run-faza-h-operational-checklist-vps.sh
#
# Opcje env:
#   SEND_SMTP_TEST=1 TEST_EMAIL=twoj@gmail.com  — test wysyłki na koniec
#   RUN_DIGEST=1                                — ręczny digest (in-app + e-mail)
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
FAIL=0

step() {
  local title="$1"
  shift
  echo ""
  echo "######## $title ########"
  if "$@"; then
    echo "OK: $title"
  else
    echo "UWAGA: $title" >&2
    FAIL=1
  fi
}

read_env_val() {
  local key="$1"
  [[ -f "$ENV_FILE" ]] || return
  grep -E "^${key}=" "$ENV_FILE" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"' | tr -d "'"
}

DOMAIN=""
from="$(read_env_val CAMPAIGN_FROM_EMAIL)"
[[ -z "${from// }" ]] && from="$(read_env_val ADMIN_EMAIL)"
if [[ -n "${from// }" ]]; then
  DOMAIN="${from##*@}"
  DOMAIN="${DOMAIN%%>}"
  DOMAIN="${DOMAIN// /}"
fi
[[ -z "${DOMAIN// }" ]] && DOMAIN="netpunkt.pl"

echo "Faza H operacyjna — domena nadawcy: ${DOMAIN}"
echo "Patrz: deploy/POST_DEPLOY_CHECKLIST.md (sklep + maile)"

step "Sekrety cronów sklepu" bash "$ROOT/deploy/ensure-shop-cron-secrets-vps.sh"

echo ""
echo "######## Postfix tożsamość (SPF/DKIM Gmail) ########"
if [[ -x "$ROOT/deploy/configure-postfix-outbound-domain-vps.sh" ]]; then
  bash "$ROOT/deploy/configure-postfix-outbound-domain-vps.sh" "$DOMAIN" || { echo "UWAGA: configure-postfix" >&2; FAIL=1; }
else
  echo "Brak configure-postfix — vps-git-sync main (#257+)" >&2
  FAIL=1
fi

step "DNS SPF/DKIM" bash "$ROOT/deploy/verify-spf-dkim-dns-vps.sh" "$DOMAIN"
step "Smoke SMTP / edge" bash "$ROOT/deploy/verify-smtp-outbound-vps.sh"

step "Sklep marketplace" bash "$ROOT/deploy/verify-shop-platform-vps.sh"

echo ""
echo "######## Crony sklepu (ceny / digest / alerty) ########"
if bash "$ROOT/deploy/vps-install-service-crons.sh"; then
  echo "OK: crony zainstalowane"
else
  echo "UWAGA: vps-install-service-crons" >&2
  FAIL=1
fi

if [[ "${RUN_DIGEST:-0}" == "1" ]]; then
  step "Digest sklepu (ręcznie)" bash "$ROOT/deploy/run-shop-weekly-digest-vps.sh"
fi

if [[ "${SEND_SMTP_TEST:-0}" == "1" && -n "${TEST_EMAIL:-}" ]]; then
  step "Test e-mail" bash "$ROOT/deploy/verify-smtp-outbound-vps.sh" --test-email "$TEST_EMAIL"
fi

if [[ -x "$ROOT/deploy/warn-postfix-mailq-deferred-vps.sh" ]]; then
  bash "$ROOT/deploy/warn-postfix-mailq-deferred-vps.sh" || true
fi

echo ""
if [[ "$FAIL" -ne 0 ]]; then
  echo "Faza H — część kroków z UWAGAMI (szczegóły powyżej)." >&2
  exit 1
fi

echo "Faza H operacyjna OK."
echo "Dalej:"
echo "  sudo bash $ROOT/deploy/run-faza-h-cashback-checklist-vps.sh"
echo "  sudo bash $ROOT/deploy/run-faza-h-complete-checklist-vps.sh  # sklep + cashback + Faza G"
echo "  sudo bash $ROOT/deploy/run-e2e-prod-vps.sh"