#!/usr/bin/env bash
# Wywołuje edge cashback-sync z sekretem crona (jak Admin → synchronizacja).
#
#   sudo bash /opt/netpunkt-src/deploy/run-cashback-sync-vps.sh
#   sudo bash /opt/netpunkt-src/deploy/run-cashback-sync-vps.sh mylead awin
#
# Domyślnie: lokalna bramka + **jedna sieć na request** (unika CPU limit edge → 504).
# Wszystkie sieci naraz (stare zachowanie): CASHBACK_SYNC_SINGLE_REQUEST=1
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

if [[ "${CASHBACK_SYNC_USE_PUBLIC:-0}" == "1" ]]; then
  BASE_URL="${BASE%/}/functions/v1/cashback-sync"
  echo "$(date -Is) POST $BASE_URL (publiczny URL)"
  CURL_EXTRA=()
else
  BASE_URL="http://127.0.0.1:${GATEWAY_PORT}/functions/v1/cashback-sync"
  echo "$(date -Is) sync przez bramkę lokalną (Host: ${PUBLIC_HOST})"
  CURL_EXTRA=(-H "Host: ${PUBLIC_HOST}")
fi

sync_one() {
  local net="${1:-}"
  local url="$BASE_URL"
  local body="{}"
  if [[ -n "$net" ]]; then
    url="${BASE_URL}?network=${net}"
    body="{\"network\":\"${net}\"}"
    echo "$(date -Is) POST $url"
  else
    echo "$(date -Is) POST $url (wszystkie sieci — wymaga CASHBACK_SYNC_SINGLE_REQUEST=1)"
  fi
  local tmp="/tmp/netpunkt-cashback-sync-${net:-all}.json"
  local code
  code="$(curl -sS -o "$tmp" -w '%{http_code}' -X POST "$url" \
    "${CURL_EXTRA[@]}" \
    -H "X-Sync-Cron-Secret: $SECRET" \
    -H "Content-Type: application/json" \
    -d "$body" \
    --max-time "${CASHBACK_SYNC_TIMEOUT_SEC:-300}")"
  echo "HTTP $code"
  head -c 1200 "$tmp" 2>/dev/null; echo
  if [[ "$code" != "200" ]]; then
    echo "Błąd $net (HTTP $code) — docker logs netpunkt-edge --tail 60 | grep -i admitad" >&2
    return 1
  fi
  return 0
}

FAIL=0
if [[ "${CASHBACK_SYNC_SINGLE_REQUEST:-0}" == "1" ]]; then
  sync_one "" || FAIL=1
else
  NETWORKS=("$@")
  if [[ ${#NETWORKS[@]} -eq 0 ]]; then
    NETWORKS=(mylead awin tradedoubler webepartners admitad)
  fi
  for net in "${NETWORKS[@]}"; do
  if ! sync_one "$net"; then
      echo "UWAGA: sync $net nie powiódł się" >&2
      FAIL=1
    fi
  done
fi

if [[ "$FAIL" -ne 0 ]]; then
  echo "Cashback-sync zakończony z błędami (sprawdź docker logs netpunkt-edge --tail 80)" >&2
  exit 1
fi

echo "$(date -Is) cashback-sync OK"