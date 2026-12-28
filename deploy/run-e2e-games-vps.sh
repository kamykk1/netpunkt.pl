#!/usr/bin/env bash
# Paczka E2E „Strefa gier” na VPS (lobby, solo kulki, Mahjong 2-os., KiK multi).
# Wymaga /etc/netpunkt/e2e.env; dla multi: E2E_TEST_EMAIL_2 / E2E_TEST_PASSWORD_2.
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
  e2e/multiplayer.spec.js
)

exec bash "$SCRIPT_DIR/run-e2e-vps.sh" "${SPECS[@]}"