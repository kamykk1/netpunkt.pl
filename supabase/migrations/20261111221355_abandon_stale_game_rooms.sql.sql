-- Stale waiting rooms (creator closed the tab) block the lobby and fail on join.
-- Auto-abandon waiting rooms older than 2 hours so the lobby stays clean.
CREATE OR REPLACE FUNCTION public.abandon_stale_game_rooms()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
v_count integer;
BEGIN
UPDATE public.game_rooms
SET status = 'abandoned', updated_date = now()
WHERE status = 'waiting'
  AND created_date < now() - interval '2 hours';
GET DIAGNOSTICS v_count = ROW_COUNT;
RETURN v_count;
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.abandon_stale_game_rooms() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.abandon_stale_game_rooms() TO authenticated;