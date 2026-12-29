-- Wiszące pokoje z testów E2E: fałszywy seated z długości JSON, mecze active bez ruchu.

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES (
  'games_stale_active_ttl_minutes',
  '30',
  'number',
  'games',
  'Po ilu minutach bez aktualizacji stanu oznaczyć porzucony mecz multiplayer (status active, bez rozliczenia)'
)
ON CONFLICT (setting_key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.game_stale_active_ttl_minutes()
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT GREATEST(
    5,
    LEAST(
      COALESCE(
        (
          SELECT NULLIF(trim(setting_value), '')::integer
          FROM public.site_settings
          WHERE setting_key = 'games_stale_active_ttl_minutes'
        ),
        30
      ),
      24 * 60
    )
  );
$$;

-- Unikalni uczestnicy (player1/2 + game_state.players[].id), nie długość tablicy z placeholderami.
CREATE OR REPLACE FUNCTION public.game_room_distinct_participant_count(gr public.game_rooms)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (
      SELECT COUNT(DISTINCT x)::integer
      FROM unnest(
        ARRAY_REMOVE(
          ARRAY[gr.player1_id, gr.player2_id]
            || public.game_room_state_player_ids(gr.game_state),
          NULL
        )
      ) AS x
      WHERE btrim(x) <> ''
    ),
    0
  );
$$;

CREATE OR REPLACE FUNCTION public.game_room_lobby_seated_count(gr public.game_rooms)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT GREATEST(
    public.game_room_distinct_participant_count(gr),
    CASE
      WHEN gr.player1_id IS NOT NULL AND btrim(gr.player1_id) <> '' THEN 1
      ELSE 0
    END
  )::integer;
$$;

CREATE OR REPLACE FUNCTION public.abandon_stale_game_rooms()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_waiting integer := 0;
  v_active integer := 0;
  v_wait_min integer := public.game_waiting_room_ttl_minutes();
  v_active_min integer := public.game_stale_active_ttl_minutes();
BEGIN
  PERFORM set_config('netpunkt.game_room_server_update', '1', true);

  UPDATE public.game_rooms gr
  SET status = 'abandoned', updated_date = now()
  WHERE gr.status = 'waiting'
    AND gr.created_date < now() - make_interval(mins => v_wait_min)
    AND public.game_room_distinct_participant_count(gr) <= 1;

  GET DIAGNOSTICS v_waiting = ROW_COUNT;

  UPDATE public.game_rooms gr
  SET status = 'abandoned', updated_date = now()
  WHERE gr.status = 'active'
    AND gr.settled_at IS NULL
    AND gr.updated_date < now() - make_interval(mins => v_active_min);

  GET DIAGNOSTICS v_active = ROW_COUNT;

  RETURN v_waiting + v_active;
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
    public.game_room_lobby_seated_count(gr) AS seated_players,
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
      OR p_key ~ '^legal_[a-z0-9_]+$'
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
        'games_waiting_room_ttl_minutes',
        'games_stale_active_ttl_minutes'
      )
    );
$$;