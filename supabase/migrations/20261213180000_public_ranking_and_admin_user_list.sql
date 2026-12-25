-- Publiczny ranking ELO (bez emaili/PII) oraz lista użytkowników dla moderatora.

CREATE OR REPLACE FUNCTION public.list_season_ranking(p_limit integer DEFAULT 100)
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
  season_peak_elo integer
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $$
  SELECT
    up.id,
    COALESCE(
      NULLIF(trim(up.display_name), ''),
      NULLIF(trim(up.login), ''),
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
    COALESCE(up.season_peak_elo, up.elo_rating, 1000)::integer AS season_peak_elo
  FROM public.user_profiles up
  WHERE COALESCE(up.is_blocked, false) = false
    AND COALESCE(up.is_advertiser, false) = false
  ORDER BY COALESCE(up.elo_rating, 1000) DESC, up.games_won DESC NULLS LAST, up.created_date ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200);
$$;

REVOKE ALL ON FUNCTION public.list_season_ranking(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_season_ranking(integer) TO anon, authenticated;

COMMENT ON FUNCTION public.list_season_ranking(integer) IS
  'Ranking sezonowy ELO — tylko pola publiczne, bez emaili i sald punktów.';

CREATE OR REPLACE FUNCTION public.admin_list_user_profiles(p_limit integer DEFAULT 500)
RETURNS TABLE (
  id uuid,
  email text,
  login text,
  display_name text,
  first_name text,
  last_name text,
  points_balance integer,
  membership_level integer,
  is_moderator boolean,
  is_blocked boolean,
  is_advertiser boolean,
  fraud_score integer,
  ads_viewed integer,
  phone_number text,
  date_of_birth date,
  street_address text,
  postal_code text,
  city text,
  country text,
  created_date timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  RETURN QUERY
  SELECT
    up.id,
    au.email::text,
    up.login,
    up.display_name,
    up.first_name,
    up.last_name,
    COALESCE(up.points_balance, 0)::integer,
    COALESCE(up.membership_level, 1)::integer,
    COALESCE(up.is_moderator, false),
    COALESCE(up.is_blocked, false),
    COALESCE(up.is_advertiser, false),
    COALESCE(up.fraud_score, 0)::integer,
    COALESCE(up.ads_viewed, 0)::integer,
    up.phone_number,
    up.date_of_birth,
    up.street_address,
    up.postal_code,
    up.city,
    up.country,
    up.created_date
  FROM public.user_profiles up
  LEFT JOIN auth.users au ON au.id = up.id
  ORDER BY up.created_date DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 500), 1), 500);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_list_user_profiles(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_user_profiles(integer) TO authenticated;