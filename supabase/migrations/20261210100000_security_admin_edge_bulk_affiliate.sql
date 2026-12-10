/*
  Edge: user_is_admin_by_id (service_role), rate limit współdzielony, prywatność e-maili w game_rooms,
  RPC masowej akceptacji ofert partnerskich.
*/

CREATE OR REPLACE FUNCTION public.user_is_admin_by_id(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT is_moderator FROM public.user_profiles WHERE id = p_user_id),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.user_is_admin_by_id(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.user_is_admin_by_id(uuid) TO service_role;

CREATE TABLE IF NOT EXISTS public.edge_rate_limits (
  rate_key text PRIMARY KEY,
  hit_count integer NOT NULL DEFAULT 0,
  reset_at timestamptz NOT NULL
);

ALTER TABLE public.edge_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.edge_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.edge_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.edge_rate_limit_check(
  p_key text,
  p_max integer,
  p_window_sec integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := now();
  v_max integer := GREATEST(1, LEAST(COALESCE(p_max, 10), 500));
  v_window integer := GREATEST(1, LEAST(COALESCE(p_window_sec, 60), 86400));
  v_row public.edge_rate_limits%ROWTYPE;
BEGIN
  IF p_key IS NULL OR length(trim(p_key)) = 0 THEN
    RETURN jsonb_build_object('allowed', true);
  END IF;

  SELECT * INTO v_row FROM public.edge_rate_limits WHERE rate_key = left(trim(p_key), 200) FOR UPDATE;
  IF NOT FOUND OR v_row.reset_at <= v_now THEN
    INSERT INTO public.edge_rate_limits (rate_key, hit_count, reset_at)
    VALUES (left(trim(p_key), 200), 1, v_now + make_interval(secs => v_window))
    ON CONFLICT (rate_key) DO UPDATE
      SET hit_count = 1, reset_at = v_now + make_interval(secs => v_window);
    RETURN jsonb_build_object('allowed', true);
  END IF;

  IF v_row.hit_count >= v_max THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'retry_after_sec', GREATEST(1, ceil(extract(epoch FROM (v_row.reset_at - v_now)))::integer)
    );
  END IF;

  UPDATE public.edge_rate_limits SET hit_count = hit_count + 1 WHERE rate_key = v_row.rate_key;
  RETURN jsonb_build_object('allowed', true);
END;
$$;

REVOKE ALL ON FUNCTION public.edge_rate_limit_check(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.edge_rate_limit_check(text, integer, integer) TO service_role;

REVOKE SELECT (player1_email, player2_email) ON public.game_rooms FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS rooms_select_participants ON public.game_rooms;
CREATE POLICY rooms_select_participants ON public.game_rooms
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR auth.uid() = created_by
    OR auth.uid()::text = player1_id
    OR auth.uid()::text = player2_id
    OR status = 'finished'
  );

CREATE OR REPLACE FUNCTION public.admin_activate_pending_affiliate_offers(
  p_admin_id uuid,
  p_marketplace text DEFAULT NULL,
  p_limit integer DEFAULT 500
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_limit integer := GREATEST(1, LEAST(COALESCE(p_limit, 500), 2000));
  v_count integer;
BEGIN
  IF NOT public.user_is_admin_by_id(p_admin_id) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  WITH picked AS (
    SELECT id
    FROM public.affiliate_offers
    WHERE status = 'pending'
      AND COALESCE(trim(tracking_url), '') <> ''
      AND (
        p_marketplace IS NULL
        OR trim(p_marketplace) = ''
        OR marketplace = trim(p_marketplace)
      )
    ORDER BY created_date
    LIMIT v_limit
  )
  UPDATE public.affiliate_offers o
  SET status = 'active',
      updated_date = now()
  FROM picked p
  WHERE o.id = p.id;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('ok', true, 'activated', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_activate_pending_affiliate_offers(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_activate_pending_affiliate_offers(uuid, text, integer) TO service_role;