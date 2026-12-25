/*
  Statystyki wizyt (3 dni), subskrypcje reklamodawcy — admin RPC.
*/

-- Wygaśnięcie planu reklamodawcy (opcjonalne)
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS advertiser_plan_expires timestamptz;

-- Wizyty na stronie (agregat zdarzeń z frontendu)
CREATE TABLE IF NOT EXISTS public.site_visit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  path text NOT NULL DEFAULT '/',
  visitor_hash text NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_site_visit_events_created_at
  ON public.site_visit_events (created_at DESC);

ALTER TABLE public.site_visit_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "site_visit_events_insert" ON public.site_visit_events;
CREATE POLICY "site_visit_events_insert"
  ON public.site_visit_events FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "site_visit_events_admin_select" ON public.site_visit_events;
CREATE POLICY "site_visit_events_admin_select"
  ON public.site_visit_events FOR SELECT
  TO authenticated
  USING (public.is_admin());

REVOKE ALL ON public.site_visit_events FROM PUBLIC;
GRANT INSERT ON public.site_visit_events TO anon, authenticated;
GRANT SELECT ON public.site_visit_events TO authenticated;

CREATE OR REPLACE FUNCTION public.record_site_visit(p_path text, p_visitor_hash text DEFAULT '')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_path text := left(COALESCE(NULLIF(trim(p_path), ''), '/'), 200);
  v_hash text := left(COALESCE(p_visitor_hash, ''), 64);
BEGIN
  INSERT INTO public.site_visit_events (path, visitor_hash)
  VALUES (v_path, v_hash);
END;
$function$;

REVOKE ALL ON FUNCTION public.record_site_visit(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_site_visit(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_dashboard_stats_3d()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $function$
DECLARE
  v_visits bigint;
  v_regs bigint;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  SELECT COUNT(*)::bigint INTO v_visits
  FROM public.site_visit_events
  WHERE created_at >= (now() - interval '3 days');

  SELECT COUNT(*)::bigint INTO v_regs
  FROM public.user_profiles
  WHERE created_date >= (now() - interval '3 days');

  RETURN jsonb_build_object(
    'visits_3d', COALESCE(v_visits, 0),
    'registrations_3d', COALESCE(v_regs, 0)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_dashboard_stats_3d() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_stats_3d() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_advertiser_subscription(
  p_user_id uuid,
  p_plan text,
  p_expires timestamptz DEFAULT NULL,
  p_is_advertiser boolean DEFAULT true
)
RETURNS public.user_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_plan text;
  v_row public.user_profiles;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  IF p_is_advertiser THEN
    v_plan := public._normalize_advertiser_plan(p_plan);
    IF v_plan IS NULL THEN
      RAISE EXCEPTION 'Invalid advertiser plan.';
    END IF;
  ELSE
    v_plan := NULL;
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);

  UPDATE public.user_profiles u
     SET is_advertiser = COALESCE(p_is_advertiser, false),
         advertiser_plan = CASE WHEN p_is_advertiser THEN v_plan ELSE NULL END,
         advertiser_plan_expires = CASE WHEN p_is_advertiser THEN p_expires ELSE NULL END,
         updated_date = now()
   WHERE u.id = p_user_id
   RETURNING * INTO v_row;

  PERFORM set_config('app.bypass_guard', 'off', true);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found.';
  END IF;

  RETURN v_row;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_set_advertiser_subscription(uuid, text, timestamptz, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_advertiser_subscription(uuid, text, timestamptz, boolean) TO authenticated;

DROP FUNCTION IF EXISTS public.admin_list_user_profiles(integer);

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
  advertiser_plan text,
  advertiser_plan_expires timestamptz,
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
    up.advertiser_plan,
    up.advertiser_plan_expires,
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