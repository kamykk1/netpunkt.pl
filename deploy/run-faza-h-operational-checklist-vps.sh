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
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
FAIL=0
FAILED_STEPS=()

step() {
  local title="$1"
  shift
  echo ""
  echo "######## $title ########"
  if "$@"; then
    echo "OK: $title"
  else
    echo "UWAGA: $title" >&2
    FAILED_STEPS+=("$title")
    FAIL=1
  fi
}

step_soft() {
  local title="$1"
  shift
  echo ""
  echo "######## $title (soft) ########"
  if "$@"; then
    echo "OK: $title"
  else
    echo "UWAGA (kontynuuję): $title — napraw SPF/DKIM/DNS lub sklep osobno" >&2
    FAILED_STEPS+=("$title (soft)")
    FAIL=1
  fi
}

read_env_val() {
  local key="$1" val=""
  [[ -f "$ENV_FILE" ]] || return 0
  val="$(grep -E "^${key}=" "$ENV_FILE" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"' | tr -d "'" || true)"
  printf '%s' "$val"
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

if [[ -x "$ROOT/deploy/configure-postfix-outbound-domain-vps.sh" ]]; then
  step "Postfix tożsamość (SPF/DKIM Gmail)" bash "$ROOT/deploy/configure-postfix-outbound-domain-vps.sh" "$DOMAIN"
else
  echo ""
  echo "######## Postfix tożsamość (SPF/DKIM Gmail) ########"
  echo "Brak configure-postfix — vps-git-sync main (#257+)" >&2
  FAILED_STEPS+=("Postfix tożsamość (brak skryptu)")
  FAIL=1
fi

if [[ "${SPF_DKIM_STRICT:-1}" == "1" ]]; then
  step "DNS SPF/DKIM" bash "$ROOT/deploy/verify-spf-dkim-dns-vps.sh" "$DOMAIN"
else
  step_soft "DNS SPF/DKIM" bash "$ROOT/deploy/verify-spf-dkim-dns-vps.sh" "$DOMAIN"
fi
step "Smoke SMTP / edge" bash "$ROOT/deploy/verify-smtp-outbound-vps.sh"

if [[ "${SHOP_SYNC_STRICT:-1}" == "1" ]]; then
  step "Sklep marketplace" bash "$ROOT/deploy/verify-shop-platform-vps.sh"
else
  step "Sklep (tylko sekrety + auth)" bash "$ROOT/deploy/verify-shop-cron-secrets-vps.sh"
fi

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
  echo "Faza H — część kroków z UWAGAMI:" >&2
  for s in "${FAILED_STEPS[@]}"; do
    echo "  - $s" >&2
  done
  echo "Diagnostyka: verify-spf-dkim-dns-vps.sh, run-shop-prices-sync-vps.sh, diagnose-shop-prices-sync-vps.sh" >&2
  echo "Pomijając DNS/sync: SPF_DKIM_STRICT=0 SHOP_SYNC_STRICT=0 sudo bash $0" >&2
  exit 1
fi

echo "Faza H operacyjna OK."
echo "Dalej:"
echo "  sudo bash $ROOT/deploy/run-faza-h-cashback-checklist-vps.sh"
echo "  sudo bash $ROOT/deploy/run-faza-h-complete-checklist-vps.sh  # sklep + cashback + Faza G"
echo "  sudo bash $ROOT/deploy/run-e2e-prod-vps.sh"