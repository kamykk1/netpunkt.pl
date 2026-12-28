#!/usr/bin/env bash
# Paczka produkcyjna: rdzeń (53) + extended (72) — bez duplikacji pojedynczych speców z pełnego run-e2e-vps.sh.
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