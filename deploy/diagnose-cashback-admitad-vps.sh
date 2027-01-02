#!/usr/bin/env bash
# Admitad sync — odpowiedź HTTP + ostatnie logi edge (bez ujawniania sekretów).
#
#   sudo bash /opt/netpunkt-src/deploy/diagnose-cashback-admitad-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
echo "=== Hub (długości kluczy) ==="
bash "$ROOT/deploy/verify-affiliate-hub-vps.sh" || true

echo ""
echo "=== Sync tylko admitad ==="
bash "$ROOT/deploy/run-cashback-sync-vps.sh" admitad || true

echo ""
echo "=== Logi edge (admitad / cashback) ==="
docker logs netpunkt-edge --tail 100 2>&1 | grep -iE 'admitad|cashback-sync|translate PL' || echo "(brak dopasowań — pełny tail: docker logs netpunkt-edge --tail 40)"