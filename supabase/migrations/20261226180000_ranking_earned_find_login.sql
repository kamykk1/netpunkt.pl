-- Ranking: łączne zarobione netPunkt; wyszukiwanie znajomych po loginie.
-- Postgres nie pozwala zmienić kolumn OUT przez CREATE OR REPLACE — najpierw DROP.

DROP FUNCTION IF EXISTS public.list_season_ranking(integer);

CREATE FUNCTION public.list_season_ranking(p_limit integer DEFAULT 100)
RETURNS TABLE (
  id uuid,
  display_name text,
  login text,
  avatar_emoji text,
  avatar_url text,
  active_frame text,
  elo_rating integer,
  current_league text,
  games_won integer,
  games_played integer,
  season_peak_elo integer,
  total_points_earned integer
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $$
  SELECT
    up.id,
    COALESCE(
      NULLIF(trim(up.login), ''),
      NULLIF(trim(up.display_name), ''),
      'Gracz'
    ) AS display_name,
    up.login,
    up.avatar_emoji,
    up.avatar_url,
    up.active_frame,
    COALESCE(up.elo_rating, 1000)::integer AS elo_rating,
    up.current_league,
    COALESCE(up.games_won, 0)::integer AS games_won,
    COALESCE(up.games_played, 0)::integer AS games_played,
    COALESCE(up.season_peak_elo, up.elo_rating, 1000)::integer AS season_peak_elo,
    COALESCE(up.total_points_earned, 0)::integer AS total_points_earned
  FROM public.user_profiles up
  WHERE COALESCE(up.is_blocked, false) = false
    AND COALESCE(up.is_advertiser, false) = false
  ORDER BY COALESCE(up.elo_rating, 1000) DESC, up.games_won DESC NULLS LAST, up.created_date ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200);
$$;

REVOKE ALL ON FUNCTION public.list_season_ranking(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_season_ranking(integer) TO anon, authenticated;

COMMENT ON FUNCTION public.list_season_ranking(integer) IS
  'Ranking sezonowy ELO — login, statystyki gier i łącznie zarobione netPunkt (bez salda i emaili).';

CREATE OR REPLACE FUNCTION public.find_user_by_login(p_login text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.user_profiles%ROWTYPE;
  v_email text;
  v_login text := lower(trim(p_login));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  IF v_login IS NULL OR length(v_login) < 2 THEN
    RETURN NULL;
  END IF;

  SELECT up.* INTO v_row
  FROM public.user_profiles up
  WHERE lower(trim(up.login)) = v_login
  LIMIT 1;

  IF NOT FOUND OR v_row.id IS NULL OR v_row.id = v_uid THEN
    RETURN NULL;
  END IF;

  SELECT au.email INTO v_email FROM auth.users au WHERE au.id = v_row.id;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'email', v_email,
    'login', v_row.login,
    'first_name', v_row.first_name,
    'last_name', v_row.last_name,
    'display_name', v_row.display_name,
    'avatar_emoji', v_row.avatar_emoji
  );
END;
$$;

REVOKE ALL ON FUNCTION public.find_user_by_login(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_user_by_login(text) TO authenticated;