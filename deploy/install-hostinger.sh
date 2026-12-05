#!/usr/bin/env bash
# Pełny instalator netpunkt na VPS Hostinger (Ubuntu/Debian).
#
# === W panelu Hostinger (przed startem) ===
# 1. VPS → wybierz Ubuntu 22.04 lub 24.04 (min. 2 GB RAM zalecane).
# 2. Domena → rekord A na IP VPS (np. netpunkt.pl i www).
# 3. Zapamiętaj root/hasło SSH (hPanel → VPS → SSH).
#
# === Na serwerze (SSH) ===
# Metoda A — repozytorium już na dysku:
#   cd /ścieżka/do/netpunkt.pl
#   sudo ADMIN_EMAIL=admin@twoja-domena.pl ADMIN_PASSWORD='SilneHaslo123!' \
#     bash deploy/install-hostinger.sh twoja-domena.pl
#
# Metoda B — klonowanie z GitHub (świeży VPS):
#   sudo apt-get update && sudo apt-get install -y git
#   sudo git clone --branch main https://github.com/kamykk1/netpunkt.pl.git /opt/netpunkt-src
#   cd /opt/netpunkt-src
#   sudo ADMIN_EMAIL=admin@twoja-domena.pl bash deploy/install-hostinger.sh twoja-domena.pl
#
# Po instalacji: bash deploy/print-vite-env.sh — wartości do Cursor Publish.

set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Uruchom jako root: sudo bash deploy/install-hostinger.sh twoja-domena.pl" >&2
  exit 1
fi

DOMAIN="${1:-}"
if [[ -z "$DOMAIN" ]]; then
  echo "Użycie: sudo bash deploy/install-hostinger.sh twoja-domena.pl" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

info() { printf '\033[0;32m[Hostinger]\033[0m %s\n' "$*"; }

export DEBIAN_FRONTEND=noninteractive

info "Pakiet podstawowy (git, curl, ufw)…"
apt-get update -qq
apt-get install -y git curl ca-certificates ufw rsync

if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH
  ufw allow 80/tcp
  ufw allow 443/tcp
  ufw --force enable || true
  info "Firewall: otwarte 22, 80, 443."
fi

# Hostinger 1 GB — opcjonalny swap, żeby Docker i build npm nie padły na OOM.
if [[ ! -f /swapfile ]] && [[ "$(free -m | awk '/^Mem:/{print $2}')" -lt 2048 ]]; then
  info "Włączam 2 GB swap (mała pamięć RAM)."
  fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=progress
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

export NETPUNKT_REPO_URL="${NETPUNKT_REPO_URL:-https://github.com/kamykk1/netpunkt.pl.git}"
export NETPUNKT_GIT_BRANCH="${NETPUNKT_GIT_BRANCH:-main}"
export NETPUNKT_SRC_DIR="${NETPUNKT_SRC_DIR:-/opt/netpunkt-src}"

# Z Hostinger hPanel czasem brakuje docker compose — install-vps to doinstaluje.
info "Uruchamiam główny instalator VPS (Docker, baza, nginx, strona)…"
bash "$ROOT/deploy/install-vps.sh" "$DOMAIN"

info "Wartości do Cursor Publish:"
bash "$ROOT/deploy/print-vite-env.sh" || true

cat <<EOF

=== Hostinger — gotowe ===
  Strona i API: https://${DOMAIN} (lub http, jeśli certbot jeszcze nie poszedł)
  Dane Postgres: wolumen Docker db-data — NIE kasuj przy update-vps.sh
  Aktualizacja z GitHub: sudo bash ${NETPUNKT_SRC_DIR}/deploy/update-vps.sh
  Timer: systemctl status netpunkt-update.timer

W Cursor Publish (netpunkt-podglad) ustaw tylko VITE_SUPABASE_URL
z wyjścia print-vite-env.sh (API_EXTERNAL_URL).

EOF