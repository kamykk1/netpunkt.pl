#!/usr/bin/env bash
# Naprawa timeout opendkim przy starcie systemd (Ubuntu/Debian).
#   sudo bash /opt/netpunkt-src/deploy/fix-opendkim-service-vps.sh
set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash $0" >&2
  exit 1
fi

if [[ ! -f /etc/opendkim.conf ]]; then
  echo "Brak /etc/opendkim.conf — najpierw install-opendkim-postfix-vps.sh" >&2
  exit 1
fi

# Foreground + Type=simple (Type=forking + Background no = timeout)
if grep -q '^Background[[:space:]]*yes' /etc/opendkim.conf; then
  sed -i 's/^Background[[:space:]]*yes/Background                  no/' /etc/opendkim.conf
fi
grep -q '^UserID' /etc/opendkim.conf && sed -i 's/^UserID.*/UserID                  opendkim:opendkim/' /etc/opendkim.conf
grep -q '^PidFile' /etc/opendkim.conf || echo 'PidFile                 /run/opendkim/opendkim.pid' >> /etc/opendkim.conf

mkdir -p /run/opendkim
chown opendkim:opendkim /run/opendkim 2>/dev/null || chown opendkim:opendkim /run/opendkim

mkdir -p /etc/systemd/system/opendkim.service.d
cat >/etc/systemd/system/opendkim.service.d/override.conf <<'EOF'
[Service]
Type=simple
TimeoutStartSec=120
EOF

systemctl daemon-reload

if ! opendkim -n -x /etc/opendkim.conf 2>/tmp/opendkim-n.log; then
  echo "Błąd konfiguracji opendkim -n:" >&2
  cat /tmp/opendkim-n.log >&2
  exit 1
fi

systemctl enable opendkim
systemctl restart opendkim
sleep 1

if systemctl is-active --quiet opendkim; then
  echo "OK: opendkim active (running)"
  ss -lntp 2>/dev/null | grep ':8891' || true
  systemctl restart postfix 2>/dev/null || true
else
  echo "opendkim nadal nie działa:" >&2
  systemctl status opendkim --no-pager >&2 || true
  journalctl -xeu opendkim.service --no-pager -n 40 >&2 || true
  exit 1
fi