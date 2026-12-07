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

while true; do
  row="$(compose_db -tA -c "SELECT id::text FROM public.deployment_requests WHERE status = 'pending' ORDER BY created_date ASC LIMIT 1;" 2>/dev/null)" || row=""
  if [[ -z "${row// }" ]]; then
    sleep "$INTERVAL"
    continue
  fi
  req_id="${row//[$'\t\r\n ']}"
  log "Start aktualizacji (żądanie $req_id)"
  compose_db -c "UPDATE public.deployment_requests SET status = 'running', started_at = now() WHERE id = '${req_id}'::uuid AND status = 'pending';"

  log_file="$(mktemp)"
  set +e
  bash "$SRC_DIR/deploy/update-vps.sh" >"$log_file" 2>&1
  code=$?
  set -e
  excerpt="$(tail -n 40 "$log_file")"
  rm -f "$log_file"

  status_word='failed'
  [[ $code -eq 0 ]] && status_word='completed'

  REQ_ID="$req_id" STATUS="$status_word" node -e "
const { execSync } = require('child_process');
const id = process.env.REQ_ID;
const st = process.env.STATUS;
const log = (process.env.LOG_EXCERPT || '').slice(0, 8000).replace(/'/g, \"''\");
const sql = \"UPDATE public.deployment_requests SET status = '\" + st + \"', finished_at = now(), log_excerpt = '\" + log + \"' WHERE id = '\" + id + \"'::uuid;\";
const cmd = 'docker compose -f \"' + process.env.SRC + '/deploy/stack/docker-compose.yml\" --env-file \"' + process.env.ENVF + '\" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c ' + JSON.stringify(sql);
execSync(cmd, { stdio: 'inherit' });
" LOG_EXCERPT="$excerpt" SRC="$SRC_DIR" ENVF="$ENV_FILE"

  log "Aktualizacja: $status_word (kod $code)"
  sleep "$INTERVAL"
done