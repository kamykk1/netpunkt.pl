#!/usr/bin/env bash
# Tożsamość nadawcy Postfix (HELO + mapy) — SPF/DKIM dla @netpunkt.pl przy mail(1) i edge.
#
#   sudo bash /opt/netpunkt-src/deploy/configure-postfix-outbound-domain-vps.sh netpunkt.pl
#   sudo bash /opt/netpunkt-src/deploy/configure-postfix-outbound-domain-vps.sh
#     (domena z ADMIN_EMAIL w deploy/stack/.env)
#
set -euo pipefail
trap 'echo "Błąd configure-postfix (linia ${LINENO}) — sprawdź Postfix / .env" >&2' ERR

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash $0 [domena.pl]" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_ENV="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"

# set -e: brak klucza w .env nie może zabić skryptu (grep → exit 1).
read_env_val() {
  local file="$1" key="$2" val=""
  [[ -f "$file" ]] || return 0
  val="$(grep -E "^${key}=" "$file" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"' | tr -d "'" || true)"
  printf '%s' "$val"
}

DOMAIN="${1:-}"
FROM_ADDR=""
from_raw="$(read_env_val "$STACK_ENV" CAMPAIGN_FROM_EMAIL)"
[[ -z "${from_raw// }" ]] && from_raw="$(read_env_val "$STACK_ENV" ADMIN_EMAIL)"
if [[ -n "${from_raw// }" ]]; then
  FROM_ADDR="${from_raw##*<}"
  FROM_ADDR="${FROM_ADDR%%>*}"
  FROM_ADDR="${FROM_ADDR// /}"
  [[ "$FROM_ADDR" != *@* ]] && FROM_ADDR="$from_raw"
fi

if [[ -z "${DOMAIN// }" ]]; then
  DOMAIN="${FROM_ADDR##*@}"
fi

if [[ -z "${DOMAIN// }" || "$DOMAIN" != *.* ]]; then
  echo "Podaj domenę: sudo bash $0 netpunkt.pl" >&2
  exit 1
fi

[[ -z "${FROM_ADDR// }" || "$FROM_ADDR" != *@* ]] && FROM_ADDR="noreply@${DOMAIN}"

HELO="mail.${DOMAIN}"

echo "Konfiguruję Postfix: HELO=${HELO}, domena=${DOMAIN}, nadawca=${FROM_ADDR}"

if ! command -v postconf >/dev/null 2>&1; then
  echo "Brak Postfix — install-postfix-local-mta-vps.sh" >&2
  exit 1
fi

postconf -e "myhostname = ${HELO}"
postconf -e "myorigin = ${DOMAIN}"
postconf -e "smtp_helo_name = ${HELO}"

# Wychodząca wysyłka: root@host → nadawca z .env (OpenDKIM: *@domena)
cat >/etc/postfix/generic <<EOF
# Wygenerowane przez configure-postfix-outbound-domain-vps.sh
root ${FROM_ADDR}
@localhost @${DOMAIN}
EOF

# Dopisz hostname VPS jeśli != mail.domena
short_host="$(hostname -s 2>/dev/null || hostname || true)"
fqdn="$(hostname -f 2>/dev/null || true)"
for h in "$short_host" "$fqdn"; do
  [[ -z "${h// }" ]] && continue
  [[ "$h" == "localhost" ]] && continue
  if grep -qF "@${h}" /etc/postfix/generic 2>/dev/null; then
    continue
  fi
  echo "@${h} @${DOMAIN}" >>/etc/postfix/generic
done

postmap /etc/postfix/generic
postconf -e 'smtp_generic_maps = hash:/etc/postfix/generic'

systemctl restart postfix

echo "OK: myhostname=${HELO}, smtp_helo_name=${HELO}, nadawca wychodzący → ${FROM_ADDR}"
echo "DNS SPF musi zawierać ip4:$(curl -4 -fsS --max-time 5 https://api.ipify.org 2>/dev/null || echo 'TWÓJ_IP') na ${DOMAIN}"
echo "OpenDKIM: install-opendkim-postfix-vps.sh ${DOMAIN}"
echo "Test: sudo bash $ROOT/deploy/verify-smtp-outbound-vps.sh --test-email twoj@gmail.com"