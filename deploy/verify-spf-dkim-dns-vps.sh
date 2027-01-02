#!/usr/bin/env bash
# Sprawdza rekordy SPF / DKIM / DMARC w publicznym DNS oraz opcjonalnie podpis DKIM w Postfix.
#
#   sudo bash /opt/netpunkt-src/deploy/verify-spf-dkim-dns-vps.sh netpunkt.pl
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_ENV="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
DOMAIN="${1:-}"

read_env_val() {
  local file="$1" key="$2" val=""
  [[ -f "$file" ]] || return 0
  val="$(grep -E "^${key}=" "$file" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"' | tr -d "'" || true)"
  printf '%s' "$val"
}

if [[ -z "${DOMAIN// }" ]]; then
  from="$(read_env_val "$STACK_ENV" CAMPAIGN_FROM_EMAIL)"
  [[ -z "${from// }" ]] && from="$(read_env_val "$STACK_ENV" ADMIN_EMAIL)"
  DOMAIN="${from##*@}"
  DOMAIN="${DOMAIN%%>}"
fi

SELECTOR="${DKIM_SELECTOR:-default}"
FAIL=0
warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }
info() { echo "INFO: $*"; }

if [[ -z "${DOMAIN// }" ]]; then
  echo "Użycie: $0 domena.pl" >&2
  exit 1
fi

if ! command -v dig >/dev/null 2>&1; then
  info "Brak dig — apt install dnsutils; pokazuję tylko lokalny OpenDKIM"
else
  spf="$(dig +short TXT "$DOMAIN" @8.8.8.8 2>/dev/null | tr -d '"' | paste -sd '' - || true)"
  if echo "$spf" | grep -qi 'v=spf1'; then
    ok "SPF TXT @${DOMAIN}: ${spf:0:120}…"
    if echo "$spf" | grep -q 'ip4:'; then
      ok "SPF zawiera ip4: (nadawca z VPS)"
    else
      warn "SPF bez ip4: — przy wysyłce z Postfix na VPS dodaj ip4:PUBLIC_IP"
    fi
  else
    warn "Brak rekordu SPF (TXT @${DOMAIN})"
  fi

  dkim_name="${SELECTOR}._domainkey.${DOMAIN}"
  # dig może zwrócić wiele fragmentów TXT w kilku liniach — sklej bez spacji.
  dkim="$(dig +short TXT "$dkim_name" @8.8.8.8 2>/dev/null | tr -d '"' | tr -d '\n' | tr -d '[:space:]' || true)"
  if echo "$dkim" | grep -qi 'v=DKIM1' && echo "$dkim" | grep -q 'AQAB'; then
    ok "DKIM TXT ${dkim_name} (pełny klucz, końcówka AQAB)"
  elif echo "$dkim" | grep -qi 'v=DKIM1'; then
    warn "DKIM bez pełnego klucza (brak końcówki AQAB) — w Simply wklej całą linię z print-dkim / perl; usuń stary rekord"
  else
    warn "Brak DKIM w DNS (${dkim_name}) — install-opendkim-postfix-vps.sh"
  fi

  dmarc="$(dig +short TXT "_dmarc.${DOMAIN}" @8.8.8.8 2>/dev/null | tr -d '"' | paste -sd '' - || true)"
  if echo "$dmarc" | grep -qi 'v=DMARC1'; then
    ok "DMARC _dmarc.${DOMAIN}"
  else
    info "Brak DMARC (opcjonalnie, ale Gmail lubi) — _dmarc TXT v=DMARC1; p=none; …"
  fi
fi

if systemctl is-active opendkim >/dev/null 2>&1; then
  ok "usługa opendkim active"
elif command -v opendkim-testkey >/dev/null 2>&1 && [[ -f "/etc/opendkim/keys/${DOMAIN}/${SELECTOR}.txt" ]]; then
  if opendkim-testkey -d "$DOMAIN" -s "$SELECTOR" -vvv 2>&1 | grep -q 'key OK'; then
    ok "opendkim-testkey: key OK"
  else
    warn "opendkim-testkey nie potwierdził klucza (DNS jeszcze nie propagowany?)"
  fi
else
  info "OpenDKIM nie zainstalowany — sudo bash $ROOT/deploy/install-opendkim-postfix-vps.sh $DOMAIN"
fi

echo ""
echo "Test dostarczalności: wyślij mail na Gmaila i w Gmail → Pokaż oryginał:"
echo "  SPF: PASS, DKIM: PASS."
echo "Narzędzia zewnętrzne: https://www.mail-tester.com/ (adres jednorazowy)."

[[ "$FAIL" -eq 0 ]] || exit 1
echo "=== SPF/DKIM DNS: podstawowe checki OK ==="