#!/usr/bin/env bash
# Wywołuje edge cashback-sync z sekretem crona (jak Admin → synchronizacja).
#
#   sudo bash /opt/netpunkt-src/deploy/run-cashback-sync-vps.sh
#
# Wymaga w deploy/stack/.env: PUBLIC_ORIGIN (lub API_EXTERNAL_URL), SYNC_CRON_SECRET (≥16 znaków).
# Po pierwszej zmianie sekretu: sudo bash deploy/update-vps.sh (przebudowa kontenera edge).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Brak $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck source=/dev/null
source "$ENV_FILE"
set +a

BASE="${PUBLIC_ORIGIN:-${API_EXTERNAL_URL:-}}"
SECRET="${SYNC_CRON_SECRET:-}"

if [[ -z "${BASE// }" ]]; then
  echo "Ustaw PUBLIC_ORIGIN lub API_EXTERNAL_URL w $ENV_FILE" >&2
  exit 1
fi

if [[ ${#SECRET} -lt 16 ]]; then
  echo "SYNC_CRON_SECRET w $ENV_FILE musi mieć co najmniej 16 znaków (oraz być w env kontenera edge)." >&2
  exit 1
fi

URL="${BASE%/}/functions/v1/cashback-sync"
echo "$(date -Is) POST $URL"

curl -fsS -X POST "$URL" \
  -H "X-Sync-Cron-Secret: $SECRET" \
  -H "Content-Type: application/json" \
  --max-time "${CASHBACK_SYNC_TIMEOUT_SEC:-600}"

echo
echo "$(date -Is) cashback-sync OK"