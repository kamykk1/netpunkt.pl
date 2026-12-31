#!/usr/bin/env bash
# Jedna linia DKIM TXT do panelu DNS (Simply itd.).
#   sudo bash deploy/print-dkim-txt-oneline-vps.sh netpunkt.pl
set -euo pipefail
DOMAIN="${1:-netpunkt.pl}"
SELECTOR="${DKIM_SELECTOR:-default}"
TXT="/etc/opendkim/keys/${DOMAIN}/${SELECTOR}.txt"
if [[ ! -f "$TXT" ]]; then
  echo "Brak $TXT — najpierw install-opendkim-postfix-vps.sh" >&2
  exit 1
fi
# Skleja fragmenty z pliku BIND do jednego v=DKIM1;...
awk '
  /v=DKIM1/ {
    gsub(/[()";]/, "")
    for (i = 1; i <= NF; i++) {
      if ($i ~ /^v=DKIM1/ || p) {
        p = 1
        printf "%s", $i
      }
    }
  }
' "$TXT"
echo ""