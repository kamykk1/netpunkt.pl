/*
  Ekonomia gier: wynik koła fortuny i zdrapki ustalany wyłącznie po stronie serwera.
  Blokada claim_reward / claim_solo_game_reward dla wheel i scratch z kwotą z klienta.
*/

-- ─── Koło fortuny ───────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.spin_fortune_wheel()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user           uuid := auth.uid();
  v_profile        record;
  v_last_claim     timestamptz;
  v_cooldown_hours int;
  v_segments       jsonb;
  v_n              int;
  v_idx            int;
  v_seg            jsonb;
  v_points         int;
  v_label          text;
  v_color          text;
  v_balance_after  int;
  v_description    text := 'Koło fortuny';
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT points_balance, total_points_earned INTO v_profile
  FROM public.user_profiles WHERE id = v_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  SELECT NULLIF(regexp_replace(setting_value, '\D', '', 'g'), '')::int
    INTO v_cooldown_hours
  FROM public.site_settings
  WHERE setting_key = 'wheel_cooldown_hours'
  LIMIT 1;
  v_cooldown_hours := GREATEST(1, COALESCE(v_cooldown_hours, 24));

  SELECT created_date INTO v_last_claim
  FROM public.points_history
  WHERE user_id = v_user AND type = 'wheel'
  ORDER BY created_date DESC
  LIMIT 1;

  IF v_last_claim IS NOT NULL AND (now() - v_last_claim) < make_interval(hours => v_cooldown_hours) THEN
    RAISE EXCEPTION 'Too soon. Wait before claiming again.';
  END IF;

  SELECT setting_value::jsonb INTO v_segments
  FROM public.site_settings
  WHERE setting_key = 'wheel_segments'
  LIMIT 1;

  IF v_segments IS NULL OR jsonb_typeof(v_segments) <> 'array' OR jsonb_array_length(v_segments) = 0 THEN
    v_segments := '[
      {"label": "10 pkt",  "points": 10,  "color": "#8b5cf6"},
      {"label": "25 pkt",  "points": 25,  "color": "#06b6d4"},
      {"label": "5 pkt",   "points": 5,   "color": "#ec4899"},
      {"label": "50 pkt",  "points": 50,  "color": "#f59e0b"},
      {"label": "0 pkt",   "points": 0,   "color": "#475569"},
      {"label": "100 pkt", "points": 100, "color": "#10b981"},
      {"label": "15 pkt",  "points": 15,  "color": "#3b82f6"},
      {"label": "500 pkt", "points": 500, "color": "#f43f5e"}
    ]'::jsonb;
  END IF;

  v_n := jsonb_array_length(v_segments);
  v_idx := floor(random() * v_n)::int;
  IF v_idx >= v_n THEN
    v_idx := v_n - 1;
  END IF;

  v_seg := v_segments -> v_idx;
  v_points := GREATEST(0, LEAST(500, COALESCE((v_seg ->> 'points')::int, 0)));
  v_label := COALESCE(v_seg ->> 'label', v_points::text || ' pkt');
  v_color := COALESCE(v_seg ->> 'color', '#8b5cf6');

  IF v_points <= 0 THEN
    INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
    VALUES (v_user, 0, 'wheel', v_description || ' (0 pkt)', NULL, v_profile.points_balance);

    INSERT INTO public.game_scores (user_id, game_type, score, points_earned, created_by)
    VALUES (v_user, 'wheel', 0, 0, v_user);

    RETURN jsonb_build_object(
      'segment_index', v_idx,
      'label', v_label,
      'points', 0,
      'color', v_color,
      'balance_after', v_profile.points_balance
    );
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);

  UPDATE public.user_profiles
  SET points_balance = COALESCE(points_balance, 0) + v_points,
      total_points_earned = COALESCE(total_points_earned, 0) + v_points,
      updated_date = now()
  WHERE id = v_user
  RETURNING points_balance INTO v_balance_after;

  PERFORM set_config('app.bypass_guard', 'off', true);

  INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
  VALUES (v_user, v_points, 'wheel', v_description || ': ' || v_label, NULL, v_balance_after);

  INSERT INTO public.game_scores (user_id, game_type, score, points_earned, created_by)
  VALUES (v_user, 'wheel', v_points, v_points, v_user);

  RETURN jsonb_build_object(
    'segment_index', v_idx,
    'label', v_label,
    'points', v_points,
    'color', v_color,
    'balance_after', v_balance_after
  );
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.spin_fortune_wheel() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spin_fortune_wheel() TO authenticated;

-- ─── Zdrapka ─────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.play_scratch_card()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user          uuid := auth.uid();
  v_profile       record;
  v_last_claim    timestamptz;
  v_daily_limit   int;
  v_today_count   int;
  v_r             float;
  v_win_points    int;
  v_win_label     text;
  v_cells         jsonb := '[]'::jsonb;
  v_fill          jsonb;
  v_i             int;
  v_filler_labels text[] := ARRAY['5 pkt', '10 pkt', '25 pkt', '50 pkt', '100 pkt', '500 pkt'];
  v_pick          text;
  v_balance_after int;
  v_others        text[];
  v_candidate     text;
  v_count         int;
  v_j             int;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT points_balance, total_points_earned INTO v_profile
  FROM public.user_profiles WHERE id = v_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  SELECT NULLIF(regexp_replace(setting_value, '\D', '', 'g'), '')::int
    INTO v_daily_limit
  FROM public.site_settings
  WHERE setting_key = 'scratch_daily_limit'
  LIMIT 1;
  v_daily_limit := GREATEST(1, COALESCE(v_daily_limit, 3));

  SELECT COUNT(*)::int INTO v_today_count
  FROM public.points_history
  WHERE user_id = v_user
    AND type = 'scratch'
    AND created_date >= date_trunc('day', now());

  IF v_today_count >= v_daily_limit THEN
    RAISE EXCEPTION 'Daily scratch limit reached.';
  END IF;

  SELECT created_date INTO v_last_claim
  FROM public.points_history
  WHERE user_id = v_user AND type = 'scratch'
  ORDER BY created_date DESC
  LIMIT 1;

  IF v_last_claim IS NOT NULL AND (now() - v_last_claim) < interval '30 seconds' THEN
    RAISE EXCEPTION 'Too soon. Wait before playing again.';
  END IF;

  -- Ważone losowanie (zgodne z domyślnymi wagami w UI)
  v_r := random();
  IF v_r < 0.35 THEN
    v_win_points := 5; v_win_label := '5 pkt';
  ELSIF v_r < 0.63 THEN
    v_win_points := 10; v_win_label := '10 pkt';
  ELSIF v_r < 0.81 THEN
    v_win_points := 25; v_win_label := '25 pkt';
  ELSIF v_r < 0.91 THEN
    v_win_points := 50; v_win_label := '50 pkt';
  ELSIF v_r < 0.98 THEN
    v_win_points := 100; v_win_label := '100 pkt';
  ELSE
    v_win_points := 500; v_win_label := '500 pkt 💎';
  END IF;
  v_win_points := LEAST(500, GREATEST(0, v_win_points));

  v_others := ARRAY[]::text[];
  FOREACH v_pick IN ARRAY v_filler_labels LOOP
    IF v_pick <> v_win_label THEN
      v_others := array_append(v_others, v_pick);
    END IF;
  END LOOP;
  IF array_length(v_others, 1) IS NULL THEN
    v_others := ARRAY['5 pkt', '10 pkt', '25 pkt'];
  END IF;

  -- Trzy wygrane + 6 wypełniaczy bez potrójnego dopasowania innej nagrody
  v_cells := v_cells || jsonb_build_array(
    jsonb_build_object('label', v_win_label, 'points', v_win_points),
    jsonb_build_object('label', v_win_label, 'points', v_win_points),
    jsonb_build_object('label', v_win_label, 'points', v_win_points)
  );

  FOR v_i IN 1..6 LOOP
    LOOP
      v_pick := v_others[1 + floor(random() * array_length(v_others, 1))::int];
      v_count := 0;
      FOR v_j IN 0 .. jsonb_array_length(v_cells) - 1 LOOP
        IF (v_cells -> v_j ->> 'label') = v_pick THEN
          v_count := v_count + 1;
        END IF;
      END LOOP;
      EXIT WHEN v_count < 2;
    END LOOP;
    v_cells := v_cells || jsonb_build_array(jsonb_build_object('label', v_pick, 'points', 0));
  END LOOP;

  SELECT jsonb_agg(elem ORDER BY random())
    INTO v_cells
  FROM jsonb_array_elements(v_cells) AS elem;

  PERFORM set_config('app.bypass_guard', 'on', true);

  UPDATE public.user_profiles
  SET points_balance = COALESCE(points_balance, 0) + v_win_points,
      total_points_earned = COALESCE(total_points_earned, 0) + v_win_points,
      updated_date = now()
  WHERE id = v_user
  RETURNING points_balance INTO v_balance_after;

  PERFORM set_config('app.bypass_guard', 'off', true);

  INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
  VALUES (v_user, v_win_points, 'scratch', 'Zdrapka: ' || v_win_label, NULL, v_balance_after);

  INSERT INTO public.game_scores (user_id, game_type, score, points_earned, created_by)
  VALUES (v_user, 'scratch', v_win_points, v_win_points, v_user);

  RETURN jsonb_build_object(
    'cells', v_cells,
    'points', v_win_points,
    'prize_label', v_win_label,
    'balance_after', v_balance_after
  );
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.play_scratch_card() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.play_scratch_card() TO authenticated;

-- ─── claim_solo_game_reward: wheel / scratch tylko przez dedykowane RPC ───────

CREATE OR REPLACE FUNCTION public.claim_solo_game_reward(p_game_type text, p_score integer DEFAULT 0)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
v_user        uuid := auth.uid();
v_profile     record;
v_points      integer := 0;
v_last_claim  timestamptz;
v_min_interval interval := interval '30 seconds';
v_game_type   text := lower(trim(p_game_type));
v_description text;
v_balance_after integer;
BEGIN
IF v_user IS NULL THEN
RAISE EXCEPTION 'Not authenticated';
END IF;

IF v_game_type IN ('wheel', 'scratch') THEN
  RAISE EXCEPTION 'Use spin_fortune_wheel() or play_scratch_card() for this game.';
END IF;

SELECT points_balance, total_points_earned INTO v_profile
FROM public.user_profiles WHERE id = v_user;
IF NOT FOUND THEN
RAISE EXCEPTION 'Profile not found';
END IF;

SELECT created_date INTO v_last_claim
FROM public.points_history
WHERE user_id = v_user AND type = v_game_type
ORDER BY created_date DESC LIMIT 1;

IF v_last_claim IS NOT NULL AND (now() - v_last_claim) < v_min_interval THEN
RAISE EXCEPTION 'Too soon. Wait before claiming again.';
END IF;

CASE v_game_type
WHEN 'quiz' THEN
v_points := LEAST(GREATEST(0, p_score * 10), 50);
v_description := 'Quiz: ' || p_score || ' poprawnych';
WHEN 'memory' THEN
v_points := 25;
v_description := 'Memory ukononczone';
WHEN 'minesweeper' THEN
v_points := 40;
v_description := 'Saper wygrany';
WHEN 'snake' THEN
v_points := LEAST(GREATEST(0, floor(p_score / 5)), 100);
v_description := 'Snake: ' || p_score || ' pkt';
ELSE
RAISE EXCEPTION 'Unknown game type: %', v_game_type;
END CASE;

IF v_points <= 0 THEN
INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
VALUES (v_user, 0, v_game_type, v_description || ' (0 pkt)', null, v_profile.points_balance);
RETURN jsonb_build_object('points', 0, 'message', 'No points awarded');
END IF;

PERFORM set_config('app.bypass_guard', 'on', true);

UPDATE public.user_profiles
SET points_balance = COALESCE(points_balance, 0) + v_points,
total_points_earned = COALESCE(total_points_earned, 0) + v_points,
updated_date = now()
WHERE id = v_user
RETURNING points_balance INTO v_balance_after;

PERFORM set_config('app.bypass_guard', 'off', true);

INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
VALUES (v_user, v_points, v_game_type, v_description, null, v_balance_after);

INSERT INTO public.game_scores (user_id, game_type, score, points_earned, created_by)
VALUES (v_user, v_game_type, p_score, v_points, v_user);

RETURN jsonb_build_object(
'points', v_points,
'balance_after', v_balance_after,
'description', v_description
);
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.claim_solo_game_reward(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_solo_game_reward(text, integer) TO authenticated;

-- ─── claim_reward: brak bezpośrednich wywołań dla źródeł gier ────────────────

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

  IF v_source = 'mission' THEN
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