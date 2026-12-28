-- Czas życia pokoju „waiting” w lobby — konfigurowalny w panelu admina (minuty).

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES (
  'games_waiting_room_ttl_minutes',
  '5',
  'number',
  'games',
  'Po ilu minutach bez dołączenia gracza zamknąć otwarty pokój multiplayer (lobby)'
)
ON CONFLICT (setting_key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.game_waiting_room_ttl_minutes()
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT GREATEST(
    1,
    LEAST(
      COALESCE(
        (
          SELECT NULLIF(trim(setting_value), '')::integer
          FROM public.site_settings
          WHERE setting_key = 'games_waiting_room_ttl_minutes'
        ),
        5
      ),
      60
    )
  );
$$;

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
  UPDATE public.game_rooms
  SET status = 'abandoned', updated_date = now()
  WHERE status = 'waiting'
    AND created_date < now() - make_interval(mins => v_min);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$fn$;

DROP FUNCTION IF EXISTS public.list_public_waiting_game_rooms(int);

CREATE FUNCTION public.list_public_waiting_game_rooms(p_limit int DEFAULT 40)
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
  seated_players integer,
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
    COALESCE(
      NULLIF(jsonb_array_length(COALESCE(NULLIF(btrim(gr.game_state), '')::jsonb->'players', '[]'::jsonb)), 0),
      CASE WHEN gr.player2_id IS NOT NULL AND btrim(gr.player2_id) <> '' THEN 2 ELSE 1 END
    )::integer AS seated_players,
    gr.created_by,
    gr.created_date,
    gr.updated_date
  FROM public.game_rooms gr
  WHERE gr.status = 'waiting'
    AND COALESCE(gr.is_private, false) = false
    AND gr.created_date > now() - make_interval(mins => public.game_waiting_room_ttl_minutes())
  ORDER BY gr.created_date DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 40), 100));
$$;

REVOKE ALL ON FUNCTION public.list_public_waiting_game_rooms(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_waiting_game_rooms(int) TO anon, authenticated;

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
        OR (
          gr.status = 'waiting'
          AND gr.created_date > now() - make_interval(mins => public.game_waiting_room_ttl_minutes())
        )
      )
    UNION ALL
    SELECT gr.game_type, gr.player2_id
    FROM public.game_rooms gr
    WHERE gr.player2_id IS NOT NULL AND btrim(gr.player2_id) <> ''
      AND gr.status = 'active'
  ) sub
  GROUP BY sub.game_type;
$$;

CREATE OR REPLACE FUNCTION public.site_setting_member_key_allowed(p_key text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(p_key, '') <> ''
    AND NOT public.site_setting_is_sensitive(p_key)
    AND (
      public.public_site_setting_key_allowed(p_key)
      OR p_key ~ '^section_[a-z0-9_]+_enabled$'
      OR p_key ~ '^daily_bonus_[a-z0-9_]+$'
      OR p_key ~ '^scratch_[a-z0-9_]+$'
      OR p_key ~ '^adsense_[a-z0-9_]+$'
      OR p_key ~ '^games_pre_ad_[a-z0-9_]+$'
      OR p_key IN (
        'wheel_cooldown_hours',
        'wheel_segments',
        'wheel_enabled',
        'event_multiplier',
        'referral_bonus_percent',
        'point_rate',
        'm2m_enabled',
        'm2m_display_name',
        'sp_enabled',
        'td_enabled',
        'reward_catalog_enabled',
        'reward_catalog_title',
        'advertiser_topup_auto_credit',
        'min_withdrawal_points',
        'max_daily_ad_views',
        'games_pre_ad_enabled',
        'games_pre_ad_source',
        'games_pre_ad_duration',
        'games_pre_ad_must_watch',
        'games_pre_ad_allow_skip',
        'games_pre_ad_show_multiplayer',
        'games_waiting_room_ttl_minutes'
      )
    );
$$;