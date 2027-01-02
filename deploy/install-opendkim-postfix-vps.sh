#!/usr/bin/env bash
# DKIM (OpenDKIM) + integracja z Postfix na VPS — pod lokalny MTA netpunkt.
#
# Użycie:
#   sudo bash /opt/netpunkt-src/deploy/install-opendkim-postfix-vps.sh netpunkt.pl
#   sudo bash /opt/netpunkt-src/deploy/install-opendkim-postfix-vps.sh
#     (domena z ADMIN_EMAIL / CAMPAIGN_FROM_EMAIL w deploy/stack/.env)
#
set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash $0 [domena.pl]" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_ENV="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"

read_env_val() {
  local file="$1" key="$2" val=""
  [[ -f "$file" ]] || return 0
  val="$(grep -E "^${key}=" "$file" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"' | tr -d "'" || true)"
  printf '%s' "$val"
}

DOMAIN="${1:-}"
if [[ -z "${DOMAIN// }" ]]; then
  from="$(read_env_val "$STACK_ENV" CAMPAIGN_FROM_EMAIL)"
  [[ -z "${from// }" ]] && from="$(read_env_val "$STACK_ENV" ADMIN_EMAIL)"
  DOMAIN="${from##*@}"
  DOMAIN="${DOMAIN%%>}"
  DOMAIN="${DOMAIN// /}"
fi

if [[ -z "${DOMAIN// }" || "$DOMAIN" != *.* ]]; then
  echo "Podaj domenę: sudo bash $0 netpunkt.pl (albo ustaw ADMIN_EMAIL w $STACK_ENV)" >&2
  exit 1
fi

SELECTOR="${DKIM_SELECTOR:-default}"

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y opendkim opendkim-tools

KEY_DIR="/etc/opendkim/keys/${DOMAIN}"
mkdir -p "$KEY_DIR"

if [[ ! -f "$KEY_DIR/${SELECTOR}.private" ]]; then
  opendkim-genkey -b 2048 -d "$DOMAIN" -D "$KEY_DIR" -s "$SELECTOR" -v
fi
chown -R opendkim:opendkim /etc/opendkim/keys
chmod 750 "/etc/opendkim/keys/${DOMAIN}"
chmod 600 "$KEY_DIR/${SELECTOR}.private" 2>/dev/null || true

cat >/etc/opendkim/KeyTable <<EOF
${SELECTOR}._domainkey.${DOMAIN} ${DOMAIN}:${SELECTOR}:${KEY_DIR}/${SELECTOR}.private
EOF

cat >/etc/opendkim/SigningTable <<EOF
*@${DOMAIN} ${SELECTOR}._domainkey.${DOMAIN}
EOF

cat >/etc/opendkim/TrustedHosts <<EOF
127.0.0.1
localhost
${DOMAIN}
EOF

chown opendkim:opendkim /etc/opendkim/KeyTable /etc/opendkim/SigningTable /etc/opendkim/TrustedHosts
chmod 644 /etc/opendkim/KeyTable /etc/opendkim/SigningTable /etc/opendkim/TrustedHosts

mkdir -p /run/opendkim
chown opendkim:opendkim /run/opendkim

cat >/etc/opendkim.conf <<'EOF'
Syslog                  yes
UMask                   002
UserID                  opendkim:opendkim
PidFile                 /run/opendkim/opendkim.pid
Socket                  inet:8891@127.0.0.1
Canonicalization        relaxed/simple
Mode                    sv
SubDomains              no
# systemd: Background yes powoduje timeout przy starcie usługi
Background              no
DNSTimeout              5
SignatureAlgorithm      rsa-sha256
KeyTable                /etc/opendkim/KeyTable
SigningTable            refile:/etc/opendkim/SigningTable
ExternalIgnoreList      /etc/opendkim/TrustedHosts
InternalHosts           /etc/opendkim/TrustedHosts
EOF

# Postfix milter (idempotent)
for line in \
  'milter_protocol = 2' \
  'milter_default_action = accept' \
  'smtpd_milters = inet:127.0.0.1:8891' \
  'non_smtpd_milters = inet:127.0.0.1:8891'; do
  key="${line%%=*}"
  key="$(echo "$key" | tr -d ' ')"
  if postconf -h "$key" 2>/dev/null | grep -q .; then
    postconf -e "$line"
  else
    postconf -e "$line"
  fi
done

FIX_SERVICE="$ROOT/deploy/fix-opendkim-service-vps.sh"
if [[ -x "$FIX_SERVICE" ]]; then
  bash "$FIX_SERVICE"
else
  mkdir -p /etc/systemd/system/opendkim.service.d
  cat >/etc/systemd/system/opendkim.service.d/override.conf <<'OVR'
[Service]
Type=simple
TimeoutStartSec=120
OVR
  systemctl daemon-reload
fi

systemctl enable opendkim
if ! opendkim -n -x /etc/opendkim.conf 2>/tmp/opendkim-test.log; then
  echo "OpenDKIM konfiguracja — błąd (opendkim -n):" >&2
  cat /tmp/opendkim-test.log >&2
  exit 1
fi
if ! systemctl restart opendkim; then
  echo "opendkim nie wystartował — journalctl -xeu opendkim.service" >&2
  journalctl -xeu opendkim.service --no-pager -n 30 >&2 || true
  exit 1
fi
CONFIGURE_DOMAIN="$ROOT/deploy/configure-postfix-outbound-domain-vps.sh"
if [[ -x "$CONFIGURE_DOMAIN" ]]; then
  bash "$CONFIGURE_DOMAIN" "$DOMAIN"
else
  systemctl restart postfix
fi

PUB_IP=""
if command -v curl >/dev/null 2>&1; then
  PUB_IP="$(curl -4 -fsS --max-time 8 https://api.ipify.org 2>/dev/null || true)"
fi
[[ -z "$PUB_IP" ]] && PUB_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"

echo ""
echo "=== DNS — dodaj u rejestratora / DNS domeny ${DOMAIN} ==="
echo ""
echo "1) SPF (TXT na nazwie @ lub ${DOMAIN}):"
if [[ -n "${PUB_IP// }" ]]; then
  echo "   v=spf1 ip4:${PUB_IP} ~all"
else
  echo "   v=spf1 ip4:TWOJ_PUBLICZNY_IP_VPS ~all"
fi
echo ""
echo "2) DKIM (TXT na nazwie ${SELECTOR}._domainkey.${DOMAIN} w Simply):"
if [[ -f "$KEY_DIR/${SELECTOR}.txt" ]]; then
  cat "$KEY_DIR/${SELECTOR}.txt"
  echo ""
  echo "   --- jedna linia do wklejenia w Simply (pole Wartość) ---"
  sed -n 's/.*( "\(.*\)" )/\1/p' "$KEY_DIR/${SELECTOR}.txt" 2>/dev/null \
    | tr -d '\n' | sed 's/"[[:space:]]*"//g' || true
  echo ""
  echo "   (albo: grep -oP 'v=DKIM1[^"]+' $KEY_DIR/${SELECTOR}.txt | tr -d '\\n')"
else
  echo "   (brak pliku ${SELECTOR}.txt — sprawdź $KEY_DIR)"
fi
echo ""
echo "3) DMARC (zalecane, TXT na _dmarc.${DOMAIN}):"
echo "   v=DMARC1; p=none; rua=mailto:postmaster@${DOMAIN}"
echo ""
echo "Po propagacji DNS (zwykle 5–60 min):"
echo "  sudo bash $ROOT/deploy/verify-spf-dkim-dns-vps.sh ${DOMAIN}"
echo ""
echo "OK: OpenDKIM działa; postfix podpisuje maile z *@${DOMAIN}."