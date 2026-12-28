#!/usr/bin/env bash
# Paczka rozszerzona: przepływy użytkownika, coverage, deep, admin-tabs (bez duplikatu rdzenia).
#
#   sudo bash /opt/netpunkt-src/deploy/run-e2e-extended-vps.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SPECS=(
  e2e/extended-flows.spec.js
  e2e/extended-vps.spec.js
  e2e/extended-coverage.spec.js
  e2e/extended-deep.spec.js
  e2e/admin-tabs.spec.js
)

exec bash "$SCRIPT_DIR/run-e2e-vps.sh" "${SPECS[@]}"