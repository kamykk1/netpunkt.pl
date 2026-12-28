#!/usr/bin/env bash
# Paczka E2E „Strefa gier”: kulki solo, lobby, karciane, Mahjong/Makao/358/Pan multi, KiK.
# Wymaga /etc/netpunkt/e2e.env; multi: E2E_TEST_EMAIL_2; 3-5-8: _3; Pan: _4 (różne e-maile).
#
#   sudo bash /opt/netpunkt-src/deploy/run-e2e-games-vps.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SPECS=(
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