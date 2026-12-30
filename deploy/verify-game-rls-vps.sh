#!/usr/bin/env bash
# Smoke test RLS gier na VPS (tylko odczyt katalogu pg).
#
#   sudo bash /opt/netpunkt-src/deploy/verify-game-rls-vps.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STACK_DIR="${NETPUNKT_STACK_DIR:-${SCRIPT_DIR}/stack}"

if [[ ! -f "${STACK_DIR}/docker-compose.yml" ]]; then
  echo "Brak ${STACK_DIR}/docker-compose.yml — uruchom ze ścieżki deploy na VPS." >&2
  exit 1
fi

compose() {
  docker compose -f "${STACK_DIR}/docker-compose.yml" "$@"
}

psql_exec() {
  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "$1"
}

echo "=== Polityki UPDATE na game_rooms (authenticated) — oczekiwane: 0 ==="
psql_exec "
SELECT COUNT(*) AS update_policies
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'game_rooms'
  AND cmd = 'UPDATE';
"

echo "=== Funkcje lobby / uczestnik (oczekiwane: istnieją) ==="
psql_exec "
SELECT proname
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND proname IN (
    'list_public_waiting_game_rooms',
    'user_is_game_room_participant',
    'abandon_stale_game_rooms',
    'game_room_distinct_participant_count',
    'game_stale_active_ttl_minutes',
    'game_waiting_room_ttl_minutes'
  )
ORDER BY 1;
"

echo "=== GRANT EXECUTE list_public_waiting_game_rooms (anon + authenticated) ==="
psql_exec "
SELECT grantee, privilege_type
FROM information_schema.role_routine_grants
WHERE routine_schema = 'public'
  AND routine_name = 'list_public_waiting_game_rooms'
ORDER BY grantee;
"

echo "=== OK (sprawdź ręcznie: update_policies = 0, 4 funkcje, grant dla anon/authenticated) ==="