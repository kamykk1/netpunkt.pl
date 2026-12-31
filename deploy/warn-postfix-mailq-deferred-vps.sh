#!/usr/bin/env bash
# Informacja po wysyłce sklepu / kampanii: kolejka Postfix dla adresów @domena (brak SMTP przychodzącego).
#
#   sudo bash /opt/netpunkt-src/deploy/warn-postfix-mailq-deferred-vps.sh
#   sudo SEND_DOMAIN=netpunkt.pl bash /opt/netpunkt-src/deploy/warn-postfix-mailq-deferred-vps.sh
#
# Kod wyjścia 0 zawsze (tylko podpowiedzi dla operatora).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
# shellcheck source=/dev/null
[[ -f "$ENV_FILE" ]] && set -a && source "$ENV_FILE" && set +a

FROM="${CAMPAIGN_FROM_EMAIL:-${ADMIN_EMAIL:-}}"
SEND_DOMAIN="${SEND_DOMAIN:-}"
if [[ -z "$SEND_DOMAIN" && -n "$FROM" ]]; then
  SEND_DOMAIN="${FROM#*@}"
  SEND_DOMAIN="${SEND_DOMAIN%%>*}"
  SEND_DOMAIN="${SEND_DOMAIN//[<> ]/}"
fi
SEND_DOMAIN="${SEND_DOMAIN:-netpunkt.pl}"

if ! command -v postqueue >/dev/null 2>&1; then
  echo "INFO: brak postqueue (Postfix nie zainstalowany)."
  exit 0
fi

q="$(postqueue -p 2>/dev/null || true)"
if [[ -z "${q//[[:space:]]/}" ]] || echo "$q" | grep -q 'Mail queue is empty'; then
  echo "OK: kolejka Postfix pusta — zewnętrzni odbiorcy (Gmail, o2.pl itd.) dostają maile normalnie."
  exit 0
fi

if echo "$q" | grep -qiE "@${SEND_DOMAIN//./\\.}(\>|,| )"; then
  echo "UWAGA: w kolejce Postfix są wiadomości na *@${SEND_DOMAIN} (status deferred / Connection refused na :25)."
  echo "  To oczekiwane przy wysyłce wyłącznie (Postfix loopback-only, bez skrzynek @${SEND_DOMAIN})."
  echo "  Konta testowe / digest: używaj zewnętrznych e-maili (np. Gmail, o2.pl), nie @${SEND_DOMAIN}."
  echo "  Log: journalctl -u postfix -n 40 --no-pager | grep -E 'deferred|${SEND_DOMAIN}'"
  echo "  Wyczyść kolejkę (opcjonalnie): sudo postsuper -d ALL deferred"
else
  echo "INFO: kolejka Postfix niepusta — sprawdź: sudo mailq"
fi