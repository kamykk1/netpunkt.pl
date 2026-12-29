-- Cron/psql woła abandon_stale bez JWT — ustaw flagę jak w join_game_room RPC.

CREATE OR REPLACE FUNCTION public.abandon_stale_game_rooms()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_count integer;
  v_min integer := public.game_waiting_room_ttl_minutes();
BEGIN
  PERFORM set_config('netpunkt.game_room_server_update', '1', true);

  UPDATE public.game_rooms gr
  SET status = 'abandoned', updated_date = now()
  WHERE gr.status = 'waiting'
    AND gr.created_date < now() - make_interval(mins => v_min)
    AND public.game_room_lobby_seated_count(gr) <= 1;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$fn$;