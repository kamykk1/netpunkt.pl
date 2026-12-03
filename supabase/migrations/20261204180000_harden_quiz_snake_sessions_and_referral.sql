/*
  Quiz i Snake: nagrody tylko przez sesje serwerowe (bez p_score z klienta).
  Ujednolicenie award_referral_bonus w starszej migracji hardeningowej.
*/

-- ─── Sesje solowych gier (bez bezpośredniego dostępu z API) ─────────────────

CREATE TABLE IF NOT EXISTS public.solo_game_sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game_type    text NOT NULL,
  payload      jsonb NOT NULL DEFAULT '{}'::jsonb,
  expires_at   timestamptz NOT NULL,
  claimed      boolean NOT NULL DEFAULT false,
  points_awarded integer NOT NULL DEFAULT 0,
  created_date timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.solo_game_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS solo_game_sessions_deny ON public.solo_game_sessions;
CREATE POLICY solo_game_sessions_deny ON public.solo_game_sessions
  FOR ALL TO anon, authenticated
  USING (false);

-- ─── Quiz ───────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.start_quiz_session()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user      uuid := auth.uid();
  v_bank      jsonb := '[
    {"q":"Jaka jest stolica Francji?","a":["Paryż","Londyn","Berlin","Madryt"],"correct":0},
    {"q":"Ile wynosi pierwiastek kwadratowy z 144?","a":["10","11","12","13"],"correct":2},
    {"q":"Który pierwiastek ma symbol Au?","a":["Srebro","Złoto","Miedź","Platyna"],"correct":1},
    {"q":"W którym roku człowiek wylądował na Księżycu?","a":["1965","1967","1969","1971"],"correct":2},
    {"q":"Ile kontynentów ma Ziemia?","a":["5","6","7","8"],"correct":2},
    {"q":"Który ocean jest największy?","a":["Atlantycki","Indyjski","Arktyczny","Spokojny"],"correct":3},
    {"q":"Kto napisał Pan Tadeusz?","a":["Słowacki","Mickiewicz","Norwid","Krasicki"],"correct":1},
    {"q":"Ile nóg ma pająk?","a":["6","8","10","12"],"correct":1},
    {"q":"Jaki gaz oddychamy?","a":["CO2","N2","O2","H2"],"correct":2},
    {"q":"Która planeta jest najbliżej Słońca?","a":["Wenus","Ziemia","Mars","Merkury"],"correct":3}
  ]'::jsonb;
  v_picks      int[];
  v_questions  jsonb := '[]'::jsonb;
  v_corrects   jsonb := '{}'::jsonb;
  v_payload    jsonb;
  v_session_id uuid;
  v_i          int;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.points_history
    WHERE user_id = v_user AND type = 'quiz'
      AND created_date > now() - interval '30 seconds'
  ) THEN
    RAISE EXCEPTION 'Too soon. Wait before starting another quiz.';
  END IF;

  SELECT array_agg(sub.i ORDER BY random())
    INTO v_picks
  FROM (
    SELECT i FROM generate_series(0, jsonb_array_length(v_bank) - 1) AS i
    ORDER BY random()
    LIMIT 5
  ) sub;

  FOREACH v_i IN ARRAY v_picks LOOP
    v_questions := v_questions || jsonb_build_array(
      jsonb_build_object(
        'index', v_i,
        'q', v_bank -> v_i -> 'q',
        'a', v_bank -> v_i -> 'a'
      )
    );
    v_corrects := v_corrects || jsonb_build_object(v_i::text, v_bank -> v_i -> 'correct');
  END LOOP;

  v_payload := jsonb_build_object('questions', to_jsonb(v_picks), 'correct', v_corrects);

  INSERT INTO public.solo_game_sessions (user_id, game_type, payload, expires_at)
  VALUES (v_user, 'quiz', v_payload, now() + interval '30 minutes')
  RETURNING id INTO v_session_id;

  RETURN jsonb_build_object('session_id', v_session_id, 'questions', v_questions);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.complete_quiz_session(
  p_session_id uuid,
  p_answers    jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user     uuid := auth.uid();
  v_sess     record;
  v_correct  int := 0;
  v_i        int;
  v_qidx     int;
  v_ans      int;
  v_key      text;
  v_points   int;
  v_balance  int;
  v_profile  record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_session_id IS NULL THEN
    RAISE EXCEPTION 'Session id required';
  END IF;

  SELECT * INTO v_sess
  FROM public.solo_game_sessions
  WHERE id = p_session_id AND user_id = v_user AND game_type = 'quiz'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz session not found';
  END IF;
  IF v_sess.claimed THEN
    RAISE EXCEPTION 'Quiz session already completed';
  END IF;
  IF v_sess.expires_at < now() THEN
    RAISE EXCEPTION 'Quiz session expired';
  END IF;

  FOR v_i IN 0 .. jsonb_array_length(v_sess.payload->'questions') - 1 LOOP
    v_qidx := (v_sess.payload->'questions'->>v_i)::int;
    v_ans := COALESCE((p_answers->>v_i::text)::int, -1);
    IF v_ans = (v_sess.payload->'correct'->>v_qidx::text)::int THEN
      v_correct := v_correct + 1;
    END IF;
  END LOOP;

  v_points := LEAST(50, GREATEST(0, v_correct * 10));

  SELECT points_balance INTO v_profile FROM public.user_profiles WHERE id = v_user;

  IF v_points <= 0 THEN
    UPDATE public.solo_game_sessions SET claimed = true, points_awarded = 0 WHERE id = p_session_id;
    INSERT INTO public.points_history (user_id, amount, type, description, balance_after)
    VALUES (v_user, 0, 'quiz', 'Quiz: 0 poprawnych', v_profile.points_balance);
    RETURN jsonb_build_object('points', 0, 'correct', v_correct);
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);
  UPDATE public.user_profiles
  SET points_balance = COALESCE(points_balance, 0) + v_points,
      total_points_earned = COALESCE(total_points_earned, 0) + v_points,
      updated_date = now()
  WHERE id = v_user
  RETURNING points_balance INTO v_balance;
  PERFORM set_config('app.bypass_guard', 'off', true);

  INSERT INTO public.points_history (user_id, amount, type, description, balance_after)
  VALUES (v_user, v_points, 'quiz', 'Quiz: ' || v_correct || ' poprawnych', v_balance);

  INSERT INTO public.game_scores (user_id, game_type, score, points_earned, created_by)
  VALUES (v_user, 'quiz', v_correct, v_points, v_user);

  UPDATE public.solo_game_sessions SET claimed = true, points_awarded = v_points WHERE id = p_session_id;

  RETURN jsonb_build_object('points', v_points, 'correct', v_correct, 'balance_after', v_balance);
END;
$fn$;

-- ─── Snake ──────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.start_snake_session()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_id   uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.points_history
    WHERE user_id = v_user AND type = 'snake'
      AND created_date > now() - interval '30 seconds'
  ) THEN
    RAISE EXCEPTION 'Too soon. Wait before starting another game.';
  END IF;

  INSERT INTO public.solo_game_sessions (user_id, game_type, payload, expires_at)
  VALUES (v_user, 'snake', jsonb_build_object('started_at', now()), now() + interval '20 minutes')
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.complete_snake_session(p_session_id uuid, p_apples int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user     uuid := auth.uid();
  v_sess     record;
  v_started  timestamptz;
  v_elapsed  numeric;
  v_apples   int;
  v_points   int;
  v_balance  int;
  v_profile  record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_apples := GREATEST(0, LEAST(200, COALESCE(p_apples, 0)));

  SELECT * INTO v_sess
  FROM public.solo_game_sessions
  WHERE id = p_session_id AND user_id = v_user AND game_type = 'snake'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Snake session not found';
  END IF;
  IF v_sess.claimed THEN
    RAISE EXCEPTION 'Snake session already completed';
  END IF;
  IF v_sess.expires_at < now() THEN
    RAISE EXCEPTION 'Snake session expired';
  END IF;

  v_started := (v_sess.payload->>'started_at')::timestamptz;
  v_elapsed := EXTRACT(EPOCH FROM (now() - COALESCE(v_started, v_sess.created_date)));
  IF v_apples > 0 AND v_elapsed < (v_apples * 0.25) THEN
    RAISE EXCEPTION 'Snake score not credible for session duration';
  END IF;

  v_points := LEAST(100, GREATEST(0, v_apples * 4));
  IF v_apples < 3 THEN
    v_points := 0;
  END IF;

  SELECT points_balance INTO v_profile FROM public.user_profiles WHERE id = v_user;

  IF v_points <= 0 THEN
    UPDATE public.solo_game_sessions SET claimed = true WHERE id = p_session_id;
    RETURN jsonb_build_object('points', 0);
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);
  UPDATE public.user_profiles
  SET points_balance = COALESCE(points_balance, 0) + v_points,
      total_points_earned = COALESCE(total_points_earned, 0) + v_points,
      updated_date = now()
  WHERE id = v_user
  RETURNING points_balance INTO v_balance;
  PERFORM set_config('app.bypass_guard', 'off', true);

  INSERT INTO public.points_history (user_id, amount, type, description, balance_after)
  VALUES (v_user, v_points, 'snake', 'Snake: ' || v_apples || ' jabłek', v_balance);

  INSERT INTO public.game_scores (user_id, game_type, score, points_earned, created_by)
  VALUES (v_user, 'snake', v_apples, v_points, v_user);

  UPDATE public.solo_game_sessions SET claimed = true, points_awarded = v_points WHERE id = p_session_id;

  RETURN jsonb_build_object('points', v_points, 'balance_after', v_balance);
END;
$fn$;

REVOKE ALL ON FUNCTION public.start_quiz_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_quiz_session() TO authenticated;
REVOKE ALL ON FUNCTION public.complete_quiz_session(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_quiz_session(uuid, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.start_snake_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_snake_session() TO authenticated;
REVOKE ALL ON FUNCTION public.complete_snake_session(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_snake_session(uuid, int) TO authenticated;

-- ─── claim_solo: quiz/snake tylko przez sesje ───────────────────────────────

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

IF v_game_type IN ('wheel', 'scratch', 'quiz', 'snake') THEN
  RAISE EXCEPTION 'Use the dedicated game RPC for game type: %', v_game_type;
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
WHEN 'memory' THEN
v_points := 25;
v_description := 'Memory ukononczone';
WHEN 'minesweeper' THEN
v_points := 40;
v_description := 'Saper wygrany';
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

-- ─── Spójna definicja award_referral_bonus (skan historycznych migracji) ────

CREATE OR REPLACE FUNCTION public.award_referral_bonus(
  p_referred_user_id uuid,
  p_amount numeric,
  p_ad_view_id text DEFAULT NULL
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_referrer_id text;
  v_new_balance numeric;
  v_ad_view record;
  v_max_bonus numeric;
  v_percent numeric;
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Bonus amount must be positive.';
  END IF;
  IF p_ad_view_id IS NULL OR btrim(p_ad_view_id) = '' THEN
    RAISE EXCEPTION 'Ad view reference is required.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.referral_bonuses WHERE ad_view_id = p_ad_view_id
  ) THEN
    RETURN 0;
  END IF;

  SELECT id, user_id, completed, points_earned, ad_id
    INTO v_ad_view
  FROM public.ad_views
  WHERE id = p_ad_view_id::uuid;

  IF v_ad_view.id IS NULL THEN
    RAISE EXCEPTION 'Ad view not found.';
  END IF;
  IF v_ad_view.user_id IS DISTINCT FROM p_referred_user_id THEN
    RAISE EXCEPTION 'Ad view does not belong to referred user.';
  END IF;
  IF COALESCE(v_ad_view.completed, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Ad view is not completed.';
  END IF;

  SELECT NULLIF(regexp_replace(setting_value, '\D', '', 'g'), '')::numeric
    INTO v_percent
  FROM public.site_settings
  WHERE setting_key = 'referral_bonus_percent'
  LIMIT 1;
  v_percent := LEAST(100, GREATEST(0, COALESCE(v_percent, 10)));

  v_max_bonus := floor(COALESCE(v_ad_view.points_earned, 0) * v_percent / 100);
  IF v_max_bonus <= 0 AND v_ad_view.ad_id IS NOT NULL THEN
    SELECT floor(COALESCE(a.points_reward, 0) * v_percent / 100)
      INTO v_max_bonus
    FROM public.advertisements a
    WHERE a.id = v_ad_view.ad_id;
  END IF;
  IF v_max_bonus IS NULL OR v_max_bonus <= 0 THEN
    RETURN 0;
  END IF;
  IF p_amount > v_max_bonus THEN
    RAISE EXCEPTION 'Referral bonus exceeds allowed amount for this ad view.';
  END IF;

  SELECT referred_by INTO v_referrer_id
  FROM public.user_profiles
  WHERE id = p_referred_user_id;

  IF v_referrer_id IS NULL THEN
    RETURN 0;
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', false);

  UPDATE public.user_profiles
    SET points_balance = points_balance + p_amount,
        total_points_earned = total_points_earned + p_amount,
        referral_earnings = referral_earnings + p_amount,
        updated_date = now()
    WHERE id = v_referrer_id::uuid
    RETURNING points_balance INTO v_new_balance;

  IF NOT FOUND THEN
    PERFORM set_config('app.bypass_guard', 'off', false);
    RETURN 0;
  END IF;

  INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
  VALUES (v_referrer_id::uuid, p_amount, 'referral_bonus',
          'Bonus za polecenie', p_ad_view_id);

  INSERT INTO public.referral_bonuses (referrer_id, referrer_email, referred_user_id, referred_user_email, ad_view_id, bonus_amount)
  SELECT v_referrer_id::uuid, u.email, p_referred_user_id, ru.email, p_ad_view_id, p_amount
  FROM public.user_profiles u
  JOIN public.user_profiles ru ON ru.id = p_referred_user_id
  WHERE u.id = v_referrer_id::uuid;

  PERFORM set_config('app.bypass_guard', 'off', false);

  RETURN v_new_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.award_referral_bonus(uuid, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_referral_bonus(uuid, numeric, text) TO service_role;