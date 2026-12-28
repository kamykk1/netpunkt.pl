#!/usr/bin/env bash
# Sprawdza konfigurację testu Mahjong „wygrana przez Mam!” (E2E rig).
#
#   sudo bash /opt/netpunkt-src/deploy/verify-mahjong-e2e-rig-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_ENV="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
E2E_ENV="${NETPUNKT_E2E_ENV:-/etc/netpunkt/e2e.env}"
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

if [[ -f "$STACK_ENV" ]]; then
  allow="$(read_env_val "$STACK_ENV" ALLOW_MAHJONG_E2E_RIG)"
  if [[ "${allow:-0}" == "1" ]]; then
    ok "ALLOW_MAHJONG_E2E_RIG=1 w $STACK_ENV"
  else
    warn "Ustaw ALLOW_MAHJONG_E2E_RIG=1 w $STACK_ENV i uruchom update-vps.sh (edge)."
  fi
else
  warn "Brak $STACK_ENV"
fi

if [[ -f "$E2E_ENV" ]]; then
  rig="$(read_env_val "$E2E_ENV" MAHJONG_E2E_RIG)"
  if [[ "${rig:-}" == "1" ]]; then
    ok "MAHJONG_E2E_RIG=1 w $E2E_ENV"
  else
    warn "Dodaj MAHJONG_E2E_RIG=1 do $E2E_ENV (Playwright inaczej pomija test wygranej)."
  fi
else
  warn "Brak $E2E_ENV — skopiuj deploy/e2e.env.example"
fi

if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' 2>/dev/null | grep -qx netpunkt-edge; then
  edge_val="$(docker inspect netpunkt-edge --format '{{range .Config.Env}}{{println .}}{{end}}' 2>/dev/null | grep '^ALLOW_MAHJONG_E2E_RIG=' | cut -d= -f2- || true)"
  if [[ "${edge_val:-0}" == "1" ]]; then
    ok "Kontener netpunkt-edge: ALLOW_MAHJONG_E2E_RIG=1"
  else
    warn "Kontener edge ma ALLOW_MAHJONG_E2E_RIG=${edge_val:-brak} — przebuduj: update-vps.sh"
  fi
fi

if [[ "$FAIL" -ne 0 ]]; then
  echo "Rig Mahjong niegotowy — test games-mahjong-multi „wygrana” będzie skipped." >&2
  exit 1
fi

echo "Rig Mahjong gotowy — uruchom: sudo bash $ROOT/deploy/run-e2e-vps.sh e2e/games-mahjong-multi.spec.js"