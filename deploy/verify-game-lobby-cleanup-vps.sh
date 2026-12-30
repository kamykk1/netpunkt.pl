#!/usr/bin/env bash
# Smoke: migracja czyszczenia lobby + opcjonalne jednorazowe abandon_stale_game_rooms.
#
#   sudo bash /opt/netpunkt-src/deploy/verify-game-lobby-cleanup-vps.sh
#   RUN_ABANDON=1 sudo bash ...   # wywołaj abandon i pokaż ile zamknięto
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_DIR="${NETPUNKT_STACK_DIR:-$ROOT/deploy/stack}"
FAIL=0

warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }
info() { echo "INFO: $*"; }

if [[ ! -f "$STACK_DIR/docker-compose.yml" && ! -f "$STACK_DIR/compose.yaml" ]]; then
  warn "Brak stacku Docker w $STACK_DIR"
  exit 1
fi

cd "$STACK_DIR"
compose=(docker compose)
if ! "${compose[@]}" ps --status running db 2>/dev/null | grep -q db; then
  warn "Kontener bazy nie działa"
  exit 1
fi

psql_q() {
  "${compose[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -tA -c "$1" </dev/null
}

echo "=== Funkcje bazy (migracja 20261231020000) ==="
for fn in game_room_distinct_participant_count game_stale_active_ttl_minutes abandon_stale_game_rooms; do
  n="$(psql_q "SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = '${fn}';" | tr -d '[:space:]')"
  if [[ "${n:-0}" == "1" ]]; then
    ok "public.${fn}"
  else
    warn "Brak public.${fn} — uruchom update-vps.sh (migracje)"
  fi
done

if [[ "$FAIL" -ne 0 ]]; then
  echo "Nie sprawdzam liczników pokoi — najpierw migracje (update-vps.sh)." >&2
  exit 1
fi

echo "=== Wiszące pokoje (przed cleanup) ==="
stats="$(psql_q "
  SELECT
    COALESCE(SUM(CASE WHEN status = 'waiting' AND created_date < now() - make_interval(mins => public.game_waiting_room_ttl_minutes())
      AND public.game_room_distinct_participant_count(gr.*) <= 1 THEN 1 ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN status = 'active' AND settled_at IS NULL
      AND updated_date < now() - make_interval(mins => public.game_stale_active_ttl_minutes()) THEN 1 ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN status IN ('waiting', 'active') THEN 1 ELSE 0 END), 0)
  FROM public.game_rooms gr;
")"
IFS='|' read -r stale_wait stale_active total_open <<< "$stats"
info "Do zamknięcia: waiting(host)=${stale_wait:-?}, active(bez ruchu)=${stale_active:-?} | otwarte waiting+active łącznie=${total_open:-?}"

if [[ "${RUN_ABANDON:-0}" == "1" ]]; then
  echo "=== abandon_stale_game_rooms() ==="
  closed="$(psql_q "SELECT public.abandon_stale_game_rooms();" | tr -d '[:space:]')"
  ok "Zamknięto pokoi: ${closed:-0}"
fi

if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi

echo "Gotowe. Cron: install-abandon-stale-game-rooms-cron.sh (co 2 min). Ręcznie: RUN_ABANDON=1 $0"