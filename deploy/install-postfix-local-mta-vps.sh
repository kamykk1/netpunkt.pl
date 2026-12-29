#!/usr/bin/env bash
# Lokalny MTA (Postfix) — wysyłka z localhost dla GoTrue i edge (kampanie / welcome).
#
#   sudo bash /opt/netpunkt-src/deploy/install-postfix-local-mta-vps.sh
#
# Wymaga: Ubuntu/Debian. Po instalacji ustaw w deploy/stack/.env:
#   SMTP_HOST=127.0.0.1
#   SMTP_PORT=25
#   ADMIN_EMAIL=noreply@twoja-domena.pl
#
set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash $0" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

apt-get update -qq
apt-get install -y postfix mailutils libsasl2-modules

# Tylko localhost — kontenery host network łączą się z 127.0.0.1:25
postconf -e 'inet_interfaces = loopback-only'
postconf -e 'inet_protocols = ipv4'
postconf -e 'myhostname = localhost'
postconf -e 'mydestination ='
postconf -e 'relayhost ='
postconf -e 'smtp_tls_security_level = may'

# Jeśli hosting wymaga relay, edytuj ręcznie:
# postconf -e 'relayhost = [smtp.twoj-hosting.pl]:587'
# i dodaj SMTP_USER/SMTP_PASS w deploy/stack/.env (edge + gotrue)

systemctl enable postfix
systemctl restart postfix

echo "OK: Postfix nasłuchuje na 127.0.0.1 (loopback-only)."
echo "Test: echo test | mail -s 'netpunkt MTA' root"
echo "Następnie: SMTP_HOST=127.0.0.1 SMTP_PORT=25 w deploy/stack/.env + update-vps.sh"
echo "DNS: ustaw SPF/DKIM dla domeny nadawcy — inaczej Gmail może oznaczyć spam."