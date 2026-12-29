#!/usr/bin/env bash
# Paczka produkcyjna: rdzeń (54 z MAHJONG_E2E_RIG=1, inaczej 53 + 1 skip) + extended (72).
#
#   sudo bash /opt/netpunkt-src/deploy/run-e2e-prod-vps.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "=== E2E rdzeń (core) ==="
bash "$SCRIPT_DIR/run-e2e-core-vps.sh"
echo "=== E2E extended + admin ==="
bash "$SCRIPT_DIR/run-e2e-extended-vps.sh"
echo "=== Zakończono run-e2e-prod-vps (core + extended) ==="