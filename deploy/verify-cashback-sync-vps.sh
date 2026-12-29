#!/usr/bin/env bash
# Sprawdza gotowość crona cashback-sync (bez wywołania API).
#
#   sudo bash /opt/netpunkt-src/deploy/verify-cashback-sync-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_ENV="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
FAIL=0

warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }

read_env_val() {
  local file="$1" key="$2"
  if [[ ! -f "$file" ]]; then
    echo ""
    return
  fi
  grep -E "^${key}=" "$file" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"' | tr -d "'"
}

if [[ ! -f "$STACK_ENV" ]]; then
  warn "Brak $STACK_ENV"
else
  base="$(read_env_val "$STACK_ENV" PUBLIC_ORIGIN)"
  [[ -n "${base// }" ]] || base="$(read_env_val "$STACK_ENV" API_EXTERNAL_URL)"
  if [[ -n "${base// }" ]]; then
    ok "URL API: ${base%/}"
  else
    warn "Ustaw PUBLIC_ORIGIN lub API_EXTERNAL_URL w $STACK_ENV"
  fi

  secret="$(read_env_val "$STACK_ENV" SYNC_CRON_SECRET)"
  if [[ ${#secret} -ge 16 ]]; then
    ok "SYNC_CRON_SECRET w pliku .env (≥16 znaków)"
  else
    warn "SYNC_CRON_SECRET w $STACK_ENV musi mieć ≥16 znaków (potem update-vps.sh)"
  fi
fi

if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' 2>/dev/null | grep -qx netpunkt-edge; then
  edge_secret="$(docker inspect netpunkt-edge --format '{{range .Config.Env}}{{println .}}{{end}}' 2>/dev/null | grep '^SYNC_CRON_SECRET=' | cut -d= -f2- || true)"
  if [[ ${#edge_secret} -ge 16 ]]; then
    ok "Kontener netpunkt-edge: SYNC_CRON_SECRET ustawiony"
  else
    warn "Kontener edge bez SYNC_CRON_SECRET (≥16) — przebuduj: update-vps.sh"
  fi
fi

if [[ "$FAIL" -ne 0 ]]; then
  echo "Cashback-sync niegotowy — cron zakończy się błędem w run-cashback-sync-vps.sh." >&2
  exit 1
fi

echo "Cashback-sync gotowy — test: sudo bash $ROOT/deploy/run-cashback-sync-vps.sh"