-- Oczekiwanie na gracza max 5 min; publiczne liczniki (landing, anon)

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
    AND created_date < now() - interval '5 minutes';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.list_public_waiting_game_rooms(p_limit int DEFAULT 40)
RETURNS TABLE (
  id uuid,
  game_type text,
  game_mode text,
  player1_id text,
  player1_name text,
  player2_id text,
  player2_name text,
  player1_login text,
  player2_login text,
  status text,
  winner_id text,
  bet_points numeric,
  current_turn text,
  chat_enabled boolean,
  is_private boolean,
  time_per_move integer,
  point_limit numeric,
  player1_elo numeric,
  player2_elo numeric,
  max_players integer,
  created_by uuid,
  created_date timestamptz,
  updated_date timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    gr.id,
    gr.game_type,
    gr.game_mode,
    gr.player1_id,
    gr.player1_name,
    gr.player2_id,
    gr.player2_name,
    NULL::text AS player1_login,
    NULL::text AS player2_login,
    gr.status,
    gr.winner_id,
    gr.bet_points,
    gr.current_turn,
    gr.chat_enabled,
    gr.is_private,
    gr.time_per_move,
    gr.point_limit,
    gr.player1_elo,
    gr.player2_elo,
    gr.max_players,
    gr.created_by,
    gr.created_date,
    gr.updated_date
  FROM public.game_rooms gr
  WHERE gr.status = 'waiting'
    AND COALESCE(gr.is_private, false) = false
    AND gr.created_date > (now() - interval '5 minutes')
  ORDER BY gr.created_date DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 40), 100));
$$;

CREATE OR REPLACE FUNCTION public.game_presence_by_type()
RETURNS TABLE (game_type text, players_online bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT sub.game_type, COUNT(*)::bigint
  FROM (
    SELECT gr.game_type, gr.player1_id AS uid
    FROM public.game_rooms gr
    WHERE gr.player1_id IS NOT NULL AND btrim(gr.player1_id) <> ''
      AND (
        gr.status = 'active'
        OR (gr.status = 'waiting' AND gr.created_date > now() - interval '5 minutes')
      )
    UNION ALL
    SELECT gr.game_type, gr.player2_id
    FROM public.game_rooms gr
    WHERE gr.player2_id IS NOT NULL AND btrim(gr.player2_id) <> ''
      AND gr.status = 'active'
  ) sub
  GROUP BY sub.game_type;
$$;

CREATE OR REPLACE FUNCTION public.get_public_platform_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_online bigint;
  v_users bigint;
  v_points bigint;
  v_games bigint;
BEGIN
  SELECT COUNT(*)::bigint INTO v_online
  FROM public.user_presence
  WHERE last_seen_at >= (now() - interval '2 minutes');

  SELECT COUNT(*)::bigint INTO v_users FROM public.user_profiles;

  SELECT COALESCE(SUM(GREATEST(COALESCE(total_points_earned, 0), 0)), 0)::bigint INTO v_points
  FROM public.user_profiles;

  SELECT COUNT(*)::bigint INTO v_games
  FROM public.game_rooms
  WHERE status = 'finished';

  RETURN jsonb_build_object(
    'users_online', COALESCE(v_online, 0),
    'registered_users', COALESCE(v_users, 0),
    'points_earned_total', COALESCE(v_points, 0),
    'games_finished', COALESCE(v_games, 0)
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.get_public_platform_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_platform_stats() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_member_country_counts()
RETURNS TABLE (country_code text, member_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    upper(left(trim(country), 2)) AS country_code,
    COUNT(*)::bigint AS member_count
  FROM public.user_profiles
  WHERE country IS NOT NULL AND btrim(country) <> ''
  GROUP BY 1
  HAVING upper(left(trim(country), 2)) ~ '^[A-Z]{2}$'
  ORDER BY member_count DESC
  LIMIT 24;
$$;

REVOKE ALL ON FUNCTION public.get_member_country_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_member_country_counts() TO authenticated;