#!/usr/bin/env bash
# Odświeża /opt/netpunkt-src z GitHub, gdy brakuje deploy/ lub skryptów update.
# Użycie (root):
#   curl -fsSL "https://raw.githubusercontent.com/kamykk1/netpunkt.pl/main/deploy/bootstrap-vps-src.sh" | bash -s main
# albo po sklonowaniu: sudo bash deploy/bootstrap-vps-src.sh [gałąź]
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Uruchom jako root (sudo)." >&2
  exit 1
fi

BRANCH="${1:-main}"
REPO_URL="${NETPUNKT_REPO_URL:-https://github.com/kamykk1/netpunkt.pl.git}"
SRC_DIR="${NETPUNKT_SRC_DIR:-/opt/netpunkt-src}"
APP_DIR="${NETPUNKT_APP_DIR:-/var/www/netpunkt.pl}"

mkdir -p /etc/netpunkt
cat > /etc/netpunkt/update.env <<EOF
NETPUNKT_REPO_URL=${REPO_URL}
NETPUNKT_GIT_BRANCH=${BRANCH}
NETPUNKT_APP_DIR=${APP_DIR}
NETPUNKT_SRC_DIR=${SRC_DIR}
NETPUNKT_LEGACY_APP_DIR=/var/www/netpunkt
EOF
chmod 644 /etc/netpunkt/update.env
echo "Zapisano /etc/netpunkt/update.env (gałąź: ${BRANCH})"

if ! command -v git >/dev/null 2>&1; then
  echo "Brak git — zainstaluj: apt-get update && apt-get install -y git" >&2
  exit 1
fi

if [[ -d "${SRC_DIR}/.git" ]]; then
  echo "Aktualizuję istniejące repo w ${SRC_DIR}…"
  git -C "${SRC_DIR}" fetch origin "${BRANCH}" --depth 1
  git -C "${SRC_DIR}" checkout -B "${BRANCH}" FETCH_HEAD 2>/dev/null || git -C "${SRC_DIR}" checkout "${BRANCH}"
  git -C "${SRC_DIR}" reset --hard FETCH_HEAD
else
  echo "Klonuję ${REPO_URL} (${BRANCH}) → ${SRC_DIR}…"
  rm -rf "${SRC_DIR}"
  git clone --branch "${BRANCH}" --depth 1 "${REPO_URL}" "${SRC_DIR}"
fi

if [[ ! -f "${SRC_DIR}/deploy/update-vps.sh" ]]; then
  echo "Po pobraniu nadal brak deploy/update-vps.sh — sprawdź gałąź i dostęp do GitHub." >&2
  exit 1
fi

echo ""
echo "Gotowe. Następnie:"
echo "  sudo bash ${SRC_DIR}/deploy/update-vps.sh"
echo "  sudo bash ${SRC_DIR}/deploy/verify-vps-health.sh"
if [[ ! -f "${SRC_DIR}/deploy/stack/.env" ]]; then
  echo ""
  echo "Pierwsza instalacja (brak deploy/stack/.env) — jedna komenda:"
  echo "  curl -fsSL \"https://raw.githubusercontent.com/kamykk1/netpunkt.pl/main/deploy/install-fresh-vps.sh\" | sudo bash -s -- twoja-domena.pl"
  echo "Albo z już pobranego repo:"
  echo "  sudo bash ${SRC_DIR}/deploy/install-hostinger.sh twoja-domena.pl"
fi