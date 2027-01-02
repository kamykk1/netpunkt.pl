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

TMP="/tmp/netpunkt-cashback-sync-webepartners.json"
if command -v python3 >/dev/null 2>&1 && [[ -f "$TMP" ]]; then
  python3 - <<'PY'
import json, sys
try:
    d = json.load(open("/tmp/netpunkt-cashback-sync-webepartners.json"))
    nets = d.get("networks") or []
    wp = next((n for n in nets if n.get("network") == "webepartners"), {})
    stores = int(wp.get("stores") or 0)
    prep = int(wp.get("preparedStores") or 0)
    hint = wp.get("hint") or ""
    print(f"webepartners JSON: stores={stores}, preparedStores={prep}, programmes={wp.get('programmes')}")
    if hint:
        print(f"  hint: {hint}")
    if stores == 0 and prep > 0 and ("auto_import" in hint.lower() or "auto-dodawanie" in hint.lower()):
        sys.exit(2)
    if stores == 0 and prep == 0:
        print("  (0 programów z tracking URL — zaakceptuj programy w panelu WP)")
except Exception as e:
    print("parse:", e, file=sys.stderr)
PY
  ec=$?
  if [[ "$ec" -eq 2 ]]; then
    echo "Włącz cashback_auto_import_stores w Admin → Synchronizacja sieci i uruchom sync ponownie." >&2
    exit 1
  fi
fi

bash "$ROOT/deploy/verify-cashback-stores-count-vps.sh" || true

echo "OK: panel Cashback → zatwierdź i włącz nowe sklepy przed publikacją."