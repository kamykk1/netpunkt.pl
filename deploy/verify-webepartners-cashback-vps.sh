#!/usr/bin/env bash
# Test importu cashback z webepartners.pl (wymaga kluczy w site_settings + włączonego sync).
#
#   sudo bash /opt/netpunkt-src/deploy/verify-webepartners-cashback-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "=== webepartners.pl — sync test (tylko ta sieć) ==="
if ! bash "$ROOT/deploy/run-cashback-sync-vps.sh" webepartners; then
  echo "FAIL: run-cashback-sync-vps.sh webepartners" >&2
  exit 1
fi

echo "OK: sprawdź w panelu Synchronizacja sieci lub Cashback — liczba sklepów / hint w logu edge."