#!/usr/bin/env bash
# Ustawia gałąź Git dla update-vps (sudo -E na wielu VPS nie działa).
# Użycie: sudo bash deploy/set-vps-git-branch.sh cursor/literaki-financial-login-50a1
set -euo pipefail

BRANCH="${1:-cursor/literaki-financial-login-50a1}"
mkdir -p /etc/netpunkt
cat > /etc/netpunkt/update.env <<EOF
NETPUNKT_REPO_URL=https://github.com/kamykk1/netpunkt.pl.git
NETPUNKT_GIT_BRANCH=${BRANCH}
NETPUNKT_APP_DIR=/var/www/netpunkt.pl
NETPUNKT_SRC_DIR=/opt/netpunkt-src
NETPUNKT_LEGACY_APP_DIR=/var/www/netpunkt
EOF
chmod 644 /etc/netpunkt/update.env
echo "Zapisano /etc/netpunkt/update.env (gałąź: ${BRANCH})"
echo "Aktualizacja: sudo bash /opt/netpunkt-src/deploy/update-vps.sh"