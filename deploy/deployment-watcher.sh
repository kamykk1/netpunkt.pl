#!/usr/bin/env bash
# Na VPS: nasłuchuje kolejki deployment_requests i uruchamia update-vps.sh (baza bez kasowania).
set -euo pipefail

SRC_DIR="${NETPUNKT_SRC_DIR:-/opt/netpunkt-src}"
ENV_FILE="$SRC_DIR/deploy/stack/.env"
INTERVAL="${NETPUNKT_DEPLOY_POLL_SEC:-20}"

compose_db() {
  docker compose -f "$SRC_DIR/deploy/stack/docker-compose.yml" --env-file "$ENV_FILE" \
    exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"
}

log() { echo "[$(date -Iseconds)] $*"; }

[[ -f "$ENV_FILE" ]] || { log "Brak $ENV_FILE"; exit 1; }

is_uuid() {
  [[ "$1" =~ ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$ ]]
}

while true; do
  # 180 min = dawne p_max_hours(3)
  compose_db -c "SELECT public.expire_stale_deployment_requests(180);" >/dev/null 2>&1 || true

  row="$(compose_db -tA -c "SELECT id::text FROM public.deployment_requests WHERE status = 'pending' ORDER BY created_date ASC LIMIT 1;" 2>/dev/null)" || row=""
  if [[ -z "${row// }" ]]; then
    sleep "$INTERVAL"
    continue
  fi
  req_id="${row//[$'\t\r\n ']}"
  if ! is_uuid "$req_id"; then
    log "Pominięto nieprawidłowe id żądania: $req_id"
    sleep "$INTERVAL"
    continue
  fi

  log "Start aktualizacji (żądanie $req_id)"
  compose_db -v "req_id=${req_id}" -c "UPDATE public.deployment_requests SET status = 'running', started_at = now() WHERE id = :'req_id'::uuid AND status = 'pending';"

  log_file="$(mktemp)"
  set +e
  bash "$SRC_DIR/deploy/update-vps.sh" >"$log_file" 2>&1
  code=$?
  set -e
  excerpt="$(tail -n 40 "$log_file" | head -c 8000)"
  rm -f "$log_file"

  status_word='failed'
  [[ $code -eq 0 ]] && status_word='completed'

  excerpt_b64="$(printf '%s' "$excerpt" | base64 -w 0 2>/dev/null || printf '%s' "$excerpt" | base64 | tr -d '\n')"

  compose_db \
    -v "req_id=${req_id}" \
    -v "st=${status_word}" \
    -v "log_b64=${excerpt_b64}" \
    -c "UPDATE public.deployment_requests SET status = :'st', finished_at = now(), log_excerpt = convert_from(decode(:'log_b64', 'base64'), 'UTF8') WHERE id = :'req_id'::uuid;"

  log "Aktualizacja: $status_word (kod $code)"
  sleep "$INTERVAL"
done