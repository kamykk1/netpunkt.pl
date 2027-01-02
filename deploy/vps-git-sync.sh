#!/usr/bin/env bash
# Bezpieczny pull na VPS (depth-1 nie tworzy origin/main dopóki nie zrobisz fetch gałęzi).
# Użycie (root): sudo bash /opt/netpunkt-src/deploy/vps-git-sync.sh [gałąź]
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash deploy/vps-git-sync.sh" >&2
  exit 1
fi

if [[ -f /etc/netpunkt/update.env ]]; then
  set -a
  # shellcheck disable=SC1091
  source /etc/netpunkt/update.env
  set +a
fi

BRANCH="${1:-${NETPUNKT_GIT_BRANCH:-main}}"
REPO_URL="${NETPUNKT_REPO_URL:-https://github.com/kamykk1/netpunkt.pl.git}"
SRC_DIR="${NETPUNKT_SRC_DIR:-/opt/netpunkt-src}"

if [[ ! -d "${SRC_DIR}/.git" ]]; then
  echo "Brak repo w ${SRC_DIR} — uruchom: sudo bash deploy/bootstrap-vps-src.sh ${BRANCH}" >&2
  exit 1
fi

echo "Pobieram ${REPO_URL} gałąź ${BRANCH}…"
git -C "${SRC_DIR}" remote get-url origin >/dev/null 2>&1 || git -C "${SRC_DIR}" remote add origin "${REPO_URL}"
git -C "${SRC_DIR}" fetch origin "${BRANCH}" --depth 1
git -C "${SRC_DIR}" checkout -B "${BRANCH}" FETCH_HEAD 2>/dev/null || git -C "${SRC_DIR}" checkout "${BRANCH}"
git -C "${SRC_DIR}" reset --hard FETCH_HEAD
echo "HEAD: $(git -C "${SRC_DIR}" rev-parse --short HEAD) (${BRANCH})"
if [[ ! -x "${SRC_DIR}/deploy/verify-cashback-stores-count-vps.sh" ]]; then
  echo "UWAGA: stary checkout — brak verify-cashback-stores-count (zrób fetch main ponownie lub update-vps.sh)." >&2
else
  echo "Nowe narzędzia Fazy H: verify-cashback-stores-count-vps.sh, run-faza-h-closeout-vps.sh"
fi