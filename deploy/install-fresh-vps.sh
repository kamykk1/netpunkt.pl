#!/usr/bin/env bash
# Netpunkt — jednorazowa instalacja na świeżym VPS (Ubuntu/Debian 22.04+).
#
# === Wymagania przed startem ===
# - Rekord DNS A (i opcjonalnie www) wskazuje na IP tego serwera.
# - Root lub sudo bez hasła w tej sesji.
#
# === Jedna komenda (zalecane) ===
#   curl -fsSL "https://raw.githubusercontent.com/kamykk1/netpunkt.pl/main/deploy/install-fresh-vps.sh" \
#     | sudo env ADMIN_EMAIL="admin@twoja-domena.pl" ADMIN_PASSWORD='SilneHaslo123!' bash -s -- twoja-domena.pl
#
# Gałąź inna niż main:
#   curl -fsSL ".../install-fresh-vps.sh" | sudo NETPUNKT_GIT_BRANCH=main bash -s -- twoja-domena.pl
#
# Ponowna instalacja od zera (UWAGA: nie kasuje bazy Docker bez ręcznego docker volume rm):
#   sudo FORCE_REINSTALL=1 bash /opt/netpunkt-src/deploy/install-fresh-vps.sh twoja-domena.pl

set -euo pipefail

info() { printf '\033[0;32m[instalator]\033[0m %s\n' "$*"; }
warn() { printf '\033[0;33m[uwaga]\033[0m %s\n' "$*"; }

if [[ "${EUID}" -ne 0 ]]; then
  echo "Uruchom jako root: curl … | sudo bash -s -- twoja-domena.pl" >&2
  exit 1
fi

DOMAIN="${1:-}"
if [[ -z "$DOMAIN" ]] || [[ "$DOMAIN" == -* ]]; then
  cat >&2 <<'EOF'
Użycie:
  sudo bash deploy/install-fresh-vps.sh twoja-domena.pl

Przykład z GitHub (świeży VPS):
  curl -fsSL "https://raw.githubusercontent.com/kamykk1/netpunkt.pl/main/deploy/install-fresh-vps.sh" \
    | sudo ADMIN_EMAIL=admin@twoja-domena.pl bash -s -- twoja-domena.pl
EOF
  exit 1
fi

REPO_URL="${NETPUNKT_REPO_URL:-https://github.com/kamykk1/netpunkt.pl.git}"
BRANCH="${NETPUNKT_GIT_BRANCH:-main}"
SRC_DIR="${NETPUNKT_SRC_DIR:-/opt/netpunkt-src}"
APP_DIR="${NETPUNKT_APP_DIR:-/var/www/netpunkt.pl}"

export NETPUNKT_REPO_URL="$REPO_URL"
export NETPUNKT_GIT_BRANCH="$BRANCH"
export NETPUNKT_SRC_DIR="$SRC_DIR"
export NETPUNKT_APP_DIR="$APP_DIR"
export ADMIN_EMAIL="${ADMIN_EMAIL:-admin@${DOMAIN}}"

if [[ -f "${SRC_DIR}/deploy/stack/.env" ]] && [[ "${FORCE_REINSTALL:-}" != "1" ]]; then
  warn "Wykryto istniejącą instalację (${SRC_DIR}/deploy/stack/.env)."
  echo "Aktualizacja (bez czyszczenia bazy): sudo bash ${SRC_DIR}/deploy/update-vps.sh"
  echo "Weryfikacja: sudo bash ${SRC_DIR}/deploy/verify-vps-health.sh"
  echo "Pełna reinstalacja skryptem: sudo FORCE_REINSTALL=1 bash $0 ${DOMAIN}"
  exit 0
fi

export DEBIAN_FRONTEND=noninteractive
info "Pakiet podstawowy (git, curl, rsync)…"
apt-get update -qq
apt-get install -y git curl ca-certificates rsync

mkdir -p /etc/netpunkt
cat > /etc/netpunkt/update.env <<EOF
NETPUNKT_REPO_URL=${REPO_URL}
NETPUNKT_GIT_BRANCH=${BRANCH}
NETPUNKT_APP_DIR=${APP_DIR}
NETPUNKT_SRC_DIR=${SRC_DIR}
NETPUNKT_LEGACY_APP_DIR=/var/www/netpunkt
EOF
chmod 644 /etc/netpunkt/update.env

if [[ -d "${SRC_DIR}/.git" ]]; then
  info "Aktualizuję repozytorium w ${SRC_DIR} (gałąź ${BRANCH})…"
  git -C "${SRC_DIR}" fetch origin "${BRANCH}" --depth 1
  git -C "${SRC_DIR}" checkout -B "${BRANCH}" FETCH_HEAD 2>/dev/null || git -C "${SRC_DIR}" checkout "${BRANCH}"
  git -C "${SRC_DIR}" reset --hard FETCH_HEAD
elif [[ -f "${SRC_DIR}/deploy/install-vps.sh" ]]; then
  info "Używam istniejącego katalogu ${SRC_DIR} (bez .git)."
else
  info "Klonuję ${REPO_URL} (${BRANCH}) → ${SRC_DIR}…"
  rm -rf "${SRC_DIR}"
  git clone --branch "${BRANCH}" --depth 1 "${REPO_URL}" "${SRC_DIR}"
fi

if [[ ! -x "${SRC_DIR}/deploy/install-vps.sh" ]]; then
  echo "Brak deploy/install-vps.sh po pobraniu kodu." >&2
  exit 1
fi

chmod +x "${SRC_DIR}/deploy/"*.sh 2>/dev/null || true

info "Uruchamiam instalator Hostinger/VPS (Docker, Postgres, edge, nginx, build)…"
bash "${SRC_DIR}/deploy/install-hostinger.sh" "$DOMAIN"

info "Sprawdzam zdrowie stosu…"
bash "${SRC_DIR}/deploy/verify-vps-health.sh" || warn "verify-vps-health zgłosił problem — zobacz log powyżej."

cat <<EOF

════════════════════════════════════════════════════════════
  Instalacja netpunkt na VPS — zakończona
════════════════════════════════════════════════════════════
  Domena:     https://${DOMAIN}  (lub http, jeśli certbot nie wystawił jeszcze SSL)
  Kod źródłowy: ${SRC_DIR}
  Pliki WWW:  ${APP_DIR}
  Login admin: ${ADMIN_EMAIL}
  Hasło:       ${SRC_DIR}/deploy/stack/credentials.txt

  Aktualizacja z GitHub:
    sudo bash ${SRC_DIR}/deploy/set-vps-git-branch.sh main
    sudo bash ${SRC_DIR}/deploy/update-vps.sh

  Stripe (katalog nagród) — po instalacji:
    1. Stripe Dashboard → Developers → API keys / Webhooks
    2. Edytuj ${SRC_DIR}/deploy/stack/.env (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET)
    3. cd ${SRC_DIR}/deploy/stack && docker compose --env-file .env up -d

  Szczegóły: ${SRC_DIR}/deploy/INSTALACJA-VPS.md
════════════════════════════════════════════════════════════
EOF