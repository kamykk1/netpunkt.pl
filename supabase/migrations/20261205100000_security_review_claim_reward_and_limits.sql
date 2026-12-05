/*
  Security review: claim_reward must not accept caller-chosen amounts for arbitrary sources.
  Only mission, achievement, and tournament_refund — amounts resolved server-side.
  Restores mission badge award from F11.
*/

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
  v_badge      text;
  v_badges     text;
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

  IF v_source NOT IN ('mission', 'achievement', 'tournament_refund') THEN
    RAISE EXCEPTION 'Disallowed reward source.';
  END IF;

  SELECT is_blocked INTO v_blocked FROM public.user_profiles WHERE id = v_user_id;
  IF v_blocked IS NULL THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;
  IF v_blocked THEN
    RAISE EXCEPTION 'Account is blocked.';
  END IF;

  SELECT * INTO v_limit FROM public.reward_limits WHERE source = v_source;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown reward source.';
  END IF;

  IF v_source = 'mission' THEN
    IF p_reference_id IS NULL THEN
      RAISE EXCEPTION 'Mission reference is required.';
    END IF;
    SELECT m.points_reward, m.requirement_type, m.requirement_value, m.badge_reward
      INTO v_amount, v_req_type, v_req_value, v_badge
      FROM public.missions m
     WHERE m.id = p_reference_id::uuid
       AND COALESCE(m.status, 'active') = 'active'
       AND (m.start_date IS NULL OR m.start_date <= now())
       AND (m.end_date IS NULL OR m.end_date >= now());
    IF v_amount IS NULL THEN
      RAISE EXCEPTION 'Mission not available.';
    END IF;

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

  ELSIF v_source = 'achievement' THEN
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

  ELSIF v_source = 'tournament_refund' THEN
    IF p_reference_id IS NULL THEN
      RAISE EXCEPTION 'Tournament reference is required.';
    END IF;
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
       WHERE user_id = v_user_id AND type = v_source
         AND reference_id = p_reference_id AND amount > 0
    ) THEN
      RAISE EXCEPTION 'Reward already claimed.';
    END IF;
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_today
    FROM public.points_history
   WHERE user_id = v_user_id AND type = v_source
     AND amount > 0 AND created_date >= date_trunc('day', now());

  IF v_today + v_amount > v_limit.max_per_day THEN
    RAISE EXCEPTION 'Daily reward limit reached for this activity.';
  END IF;

  IF v_badge IS NOT NULL AND btrim(v_badge) <> '' THEN
    SELECT COALESCE(badges, '[]') INTO v_badges FROM public.user_profiles WHERE id = v_user_id;
    IF v_badges NOT LIKE '%"' || v_badge || '"%' THEN
      PERFORM set_config('app.bypass_guard', 'on', true);
      UPDATE public.user_profiles
         SET badges = (
               SELECT COALESCE(jsonb_agg(x)::text, '[]')
                 FROM (
                   SELECT jsonb_array_elements_text(
                            CASE WHEN jsonb_typeof(v_badges::jsonb) = 'array'
                                 THEN v_badges::jsonb ELSE '[]'::jsonb END
                          ) AS x
                   UNION ALL SELECT v_badge
                 ) s
             ),
             updated_date = now()
       WHERE id = v_user_id;
    END IF;
  END IF;

  RETURN public.award_points_for_user(
    v_user_id, v_amount, v_source,
    COALESCE(p_description, v_source), p_reference_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_reward(text, numeric, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_reward(text, numeric, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.claim_reward(text, numeric, text, text) TO authenticated;