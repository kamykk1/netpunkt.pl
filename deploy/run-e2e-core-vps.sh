#!/usr/bin/env bash
# Regresja „rdzeń” produkcji: smoke, auth, nawigacja, trasy użytkownika + paczka gier.
# Bez extended-* i admin-tabs (szybsze ~15–25 min na VPS niż pełny run-e2e-vps.sh).
#
#   sudo bash /opt/netpunkt-src/deploy/run-e2e-core-vps.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SPECS=(
  e2e/smoke.spec.js
  e2e/vps-auth.spec.js
  e2e/navigation.spec.js
  e2e/user-routes.spec.js
  e2e/games-solo-kulki.spec.js
  e2e/games-lobby.spec.js
  e2e/games-karciane-lobby.spec.js
  e2e/games-mahjong-lobby.spec.js
  e2e/games-mahjong-multi.spec.js
  e2e/games-makao-multi.spec.js
  e2e/games-game358-multi.spec.js
  e2e/games-pan-multi.spec.js
  e2e/games-kierki-multi.spec.js
  e2e/games-bridge-multi.spec.js
  e2e/multiplayer.spec.js
)

exec bash "$SCRIPT_DIR/run-e2e-vps.sh" "${SPECS[@]}"