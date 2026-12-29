#!/usr/bin/env bash
# Porzuć pokoje multiplayer w statusie waiting starsze niż TTL z site_settings.
# Uruchamiaj z crona co 1–2 min (patrz abandon-stale-game-rooms-cron.example).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_DIR="${NETPUNKT_STACK_DIR:-$ROOT/deploy/stack}"

if [[ ! -f "$STACK_DIR/docker-compose.yml" && ! -f "$STACK_DIR/compose.yaml" ]]; then
  echo "Brak stacku Docker w $STACK_DIR" >&2
  exit 1
fi

cd "$STACK_DIR"
compose=(docker compose)
if ! "${compose[@]}" ps --status running db 2>/dev/null | grep -q db; then
  echo "Kontener bazy nie działa" >&2
  exit 1
fi

count="$("${compose[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -tA \
  -c "SELECT public.abandon_stale_game_rooms();" </dev/null | tr -d '[:space:]')"

echo "$(date -Is) abandon_stale_game_rooms → ${count:-0} pokoi (waiting bez gościa + active bez ruchu)"