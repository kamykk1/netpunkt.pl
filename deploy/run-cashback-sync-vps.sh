#!/usr/bin/env bash
# Wywołuje edge cashback-sync z sekretem crona (jak Admin → synchronizacja).
#
#   sudo bash /opt/netpunkt-src/deploy/run-cashback-sync-vps.sh
#
# Domyślnie: lokalna bramka 127.0.0.1:GATEWAY_PORT (omija publiczny nginx / CDN → mniej 504).
# Publiczny URL: CASHBACK_SYNC_USE_PUBLIC=1
#
# Wymaga w deploy/stack/.env: SYNC_CRON_SECRET (≥16 znaków), PUBLIC_ORIGIN lub API_EXTERNAL_URL (Host).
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
GATEWAY_PORT="${GATEWAY_PORT:-8000}"

if [[ -z "${BASE// }" ]]; then
  echo "Ustaw PUBLIC_ORIGIN lub API_EXTERNAL_URL w $ENV_FILE" >&2
  exit 1
fi

if [[ ${#SECRET} -lt 16 ]]; then
  echo "SYNC_CRON_SECRET w $ENV_FILE musi mieć co najmniej 16 znaków (oraz być w env kontenera edge)." >&2
  exit 1
fi

PUBLIC_HOST="${BASE#*://}"
PUBLIC_HOST="${PUBLIC_HOST%%/*}"

CURL_HEADERS=(-H "X-Sync-Cron-Secret: $SECRET" -H "Content-Type: application/json")

if [[ "${CASHBACK_SYNC_USE_PUBLIC:-0}" == "1" ]]; then
  URL="${BASE%/}/functions/v1/cashback-sync"
  echo "$(date -Is) POST $URL (publiczny URL)"
else
  URL="http://127.0.0.1:${GATEWAY_PORT}/functions/v1/cashback-sync"
  CURL_HEADERS+=(-H "Host: ${PUBLIC_HOST}")
  echo "$(date -Is) POST $URL (bramka lokalna, Host: ${PUBLIC_HOST})"
fi

curl -fsS -X POST "$URL" \
  "${CURL_HEADERS[@]}" \
  --max-time "${CASHBACK_SYNC_TIMEOUT_SEC:-600}"

echo
echo "$(date -Is) cashback-sync OK"