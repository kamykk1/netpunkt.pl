/*
  # Harden point awarding (F1, F20)

  1. New table `reward_limits` — server-side per-source caps for point claims.
  2. New function `claim_reward()` — the only reward path signed-in users may call.
     Resolves the amount from the database wherever a source row exists
     (missions, achievements, tournament refunds) and otherwise clamps the
     caller-supplied amount to the per-source cap. Enforces a daily cap and an
     atomic once-per-reference claim.
  3. Revokes EXECUTE on `award_points` from anon / authenticated / PUBLIC so the
     unbounded amount parameter is no longer reachable from the browser.

  Security: `claim_reward` is SECURITY DEFINER with a pinned search_path and
  derives the account from `auth.uid()` only.
*/

CREATE TABLE IF NOT EXISTS public.reward_limits (
  source           text PRIMARY KEY,
  max_per_claim    numeric NOT NULL DEFAULT 500,
  max_per_day      numeric NOT NULL DEFAULT 2000,
  once_per_reference boolean NOT NULL DEFAULT false,
  created_date     timestamptz NOT NULL DEFAULT now(),
  updated_date     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.reward_limits ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='reward_limits' AND policyname='reward_limits_select') THEN
    CREATE POLICY "reward_limits_select" ON public.reward_limits FOR SELECT TO authenticated USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='reward_limits' AND policyname='reward_limits_insert') THEN
    CREATE POLICY "reward_limits_insert" ON public.reward_limits FOR INSERT TO authenticated WITH CHECK (public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='reward_limits' AND policyname='reward_limits_update') THEN
    CREATE POLICY "reward_limits_update" ON public.reward_limits FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='reward_limits' AND policyname='reward_limits_delete') THEN
    CREATE POLICY "reward_limits_delete" ON public.reward_limits FOR DELETE TO authenticated USING (public.is_admin());
  END IF;
END $$;

INSERT INTO public.reward_limits (source, max_per_claim, max_per_day, once_per_reference) VALUES
  ('wheel',             500,   2000,  false),
  ('memory',            150,   1000,  false),
  ('minesweeper',       250,   1500,  false),
  ('quiz',              250,   1500,  false),
  ('scratch',          1000,   4000,  false),
  ('snake',             250,   1500,  false),
  ('game_win',        10000,  50000,  false),
  ('mission',         50000, 200000,  true),
  ('achievement',     50000, 200000,  true),
  ('tournament_refund',100000,500000, true),
  ('battlepass',      50000, 200000,  true)
ON CONFLICT (source) DO NOTHING;

-- Atomic single-use claim for referenced rewards (missions, achievements, refunds).
DO $$
BEGIN
  BEGIN
    CREATE UNIQUE INDEX IF NOT EXISTS points_history_unique_positive_claim
      ON public.points_history (user_id, type, reference_id)
      WHERE reference_id IS NOT NULL AND amount > 0;
  EXCEPTION WHEN unique_violation OR duplicate_table THEN
    RAISE NOTICE 'Skipping unique claim index: pre-existing duplicates';
  END;
END $$;

CREATE OR REPLACE FUNCTION public.claim_reward(
  p_source       text,
  p_amount       numeric DEFAULT NULL,
  p_description  text DEFAULT NULL,
  p_reference_id text DEFAULT NULL
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id    uuid := auth.uid();
  v_blocked    boolean;
  v_limit      public.reward_limits;
  v_amount     numeric;
  v_today      numeric;
  v_req_type   text;
  v_req_value  numeric;
  v_progress   numeric;
  v_source     text := lower(btrim(p_source));
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;
  IF p_source IS NULL OR btrim(p_source) = '' THEN
    RAISE EXCEPTION 'Reward source is required.';
  END IF;

  IF v_source IN (
    'wheel', 'scratch', 'memory', 'minesweeper', 'quiz', 'snake',
    'game_win', 'ad_view', 'ptc', 'offerwall', 'daily_wheel'
  ) THEN
    RAISE EXCEPTION 'This reward source cannot be claimed directly. Use the game or activity API.';
  END IF;

  SELECT is_blocked INTO v_blocked FROM public.user_profiles WHERE id = v_user_id;
  IF v_blocked IS NULL THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;
  IF v_blocked THEN
    RAISE EXCEPTION 'Account is blocked.';
  END IF;

  SELECT * INTO v_limit FROM public.reward_limits WHERE source = p_source;
  IF v_limit.source IS NULL THEN
    v_limit.source := p_source;
    v_limit.max_per_claim := 500;
    v_limit.max_per_day := 2000;
    v_limit.once_per_reference := false;
  END IF;

  -- Resolve the amount from the database wherever an authoritative row exists.
  IF p_source = 'mission' THEN
    IF p_reference_id IS NULL THEN
      RAISE EXCEPTION 'Mission reference is required.';
    END IF;
    SELECT m.points_reward, m.requirement_type, m.requirement_value
      INTO v_amount, v_req_type, v_req_value
      FROM public.missions m
     WHERE m.id = p_reference_id::uuid
       AND COALESCE(m.status, 'active') = 'active'
       AND (m.start_date IS NULL OR m.start_date <= now())
       AND (m.end_date IS NULL OR m.end_date >= now());
    IF v_amount IS NULL THEN
      RAISE EXCEPTION 'Mission not available.';
    END IF;

    -- Verify the requirement server-side from the caller's own counters.
    SELECT CASE v_req_type
             WHEN 'view_ads'          THEN COALESCE(up.ads_viewed, 0)
             WHEN 'earn_points'       THEN COALESCE(up.total_points_earned, 0)
             WHEN 'refer_users'       THEN COALESCE(up.referral_count, 0)
             WHEN 'consecutive_login' THEN COALESCE(up.consecutive_logins, 0)
             WHEN 'play_games'        THEN COALESCE(up.games_played, 0)
             WHEN 'win_games'         THEN COALESCE(up.games_won, 0)
             ELSE NULL
           END
      INTO v_progress
      FROM public.user_profiles up WHERE up.id = v_user_id;

    IF v_progress IS NOT NULL AND v_req_value IS NOT NULL AND v_progress < v_req_value THEN
      RAISE EXCEPTION 'Mission requirement not met.';
    END IF;

  ELSIF p_source = 'achievement' THEN
    IF p_reference_id IS NULL THEN
      RAISE EXCEPTION 'Achievement reference is required.';
    END IF;
    SELECT a.reward_value
      INTO v_amount
      FROM public.user_achievements ua
      JOIN public.achievements a ON a.id = ua.achievement_id
     WHERE ua.id = p_reference_id::uuid
       AND ua.user_id = v_user_id
       AND COALESCE(a.is_active, true);
    IF v_amount IS NULL THEN
      RAISE EXCEPTION 'Achievement not unlocked.';
    END IF;

  ELSIF p_source = 'tournament_refund' THEN
    IF p_reference_id IS NULL THEN
      RAISE EXCEPTION 'Tournament reference is required.';
    END IF;
    -- Refund exactly what was paid, and only if it was actually paid.
    SELECT -ph.amount
      INTO v_amount
      FROM public.points_history ph
     WHERE ph.user_id = v_user_id
       AND ph.type = 'tournament_entry'
       AND ph.reference_id = p_reference_id
     ORDER BY ph.created_date DESC
     LIMIT 1;
    IF v_amount IS NULL OR v_amount <= 0 THEN
      RAISE EXCEPTION 'No entry fee to refund.';
    END IF;

  ELSE
    IF p_amount IS NULL OR p_amount <= 0 THEN
      RAISE EXCEPTION 'Amount must be positive.';
    END IF;
    v_amount := LEAST(floor(p_amount), v_limit.max_per_claim);
  END IF;

  v_amount := floor(v_amount);
  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive.';
  END IF;
  IF v_amount > v_limit.max_per_claim THEN
    v_amount := v_limit.max_per_claim;
  END IF;

  IF v_limit.once_per_reference AND p_reference_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.points_history
       WHERE user_id = v_user_id AND type = p_source
         AND reference_id = p_reference_id AND amount > 0
    ) THEN
      RAISE EXCEPTION 'Reward already claimed.';
    END IF;
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_today
    FROM public.points_history
   WHERE user_id = v_user_id AND type = p_source
     AND amount > 0 AND created_date >= date_trunc('day', now());

  IF v_today + v_amount > v_limit.max_per_day THEN
    RAISE EXCEPTION 'Daily reward limit reached for this activity.';
  END IF;

  RETURN public.award_points_for_user(
    v_user_id, v_amount, p_source,
    COALESCE(p_description, p_source), p_reference_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_reward(text, numeric, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_reward(text, numeric, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.claim_reward(text, numeric, text, text) TO authenticated;

-- F1: the unbounded amount parameter must not be reachable from the browser.
REVOKE ALL ON FUNCTION public.award_points(numeric, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.award_points(numeric, text, text, text) FROM anon;
REVOKE ALL ON FUNCTION public.award_points(numeric, text, text, text) FROM authenticated;

-- F16: point spending must require a session.
REVOKE ALL ON FUNCTION public.spend_points(numeric, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.spend_points(numeric, text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.spend_points(numeric, text, text, text) TO authenticated;

-- F18: fraud scoring is a server-side concern.
REVOKE ALL ON FUNCTION public.check_and_record_fraud(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.check_and_record_fraud(text, text) FROM anon;
REVOKE ALL ON FUNCTION public.check_and_record_fraud(text, text) FROM authenticated;
