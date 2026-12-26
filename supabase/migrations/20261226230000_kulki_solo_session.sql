-- Kulki solo: sesja serwerowa (strzały jak w game-action/kulki.ts).

CREATE OR REPLACE FUNCTION public.start_kulki_solo_session()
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
    WHERE user_id = v_user AND type = 'kulki_solo'
      AND created_date > now() - interval '30 seconds'
  ) THEN
    RAISE EXCEPTION 'Too soon. Wait before starting another game.';
  END IF;

  INSERT INTO public.solo_game_sessions (user_id, game_type, payload, expires_at)
  VALUES (
    v_user,
    'kulki_solo',
    jsonb_build_object('score', 0, 'shots', 0, 'started_at', now(), 'last_shot_at', null),
    now() + interval '25 minutes'
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.kulki_solo_shot(p_session_id uuid, p_power int, p_lane int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user     uuid := auth.uid();
  v_row      record;
  v_score    int;
  v_shots    int;
  v_power    int;
  v_lane     int;
  v_roll     numeric;
  v_hit      boolean;
  v_points   int := 0;
  v_target   int := 50;
  v_finished boolean := false;
  v_award    int := 0;
  v_balance  int;
  v_elapsed  numeric;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_power := LEAST(10, GREATEST(1, COALESCE(p_power, 5)));
  v_lane := LEAST(8, GREATEST(1, COALESCE(p_lane, 4)));

  SELECT * INTO v_row
  FROM public.solo_game_sessions
  WHERE id = p_session_id AND user_id = v_user AND game_type = 'kulki_solo'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kulki session not found';
  END IF;
  IF v_row.claimed THEN
    RAISE EXCEPTION 'Kulki session already completed';
  END IF;
  IF v_row.expires_at < now() THEN
    RAISE EXCEPTION 'Kulki session expired';
  END IF;

  v_score := COALESCE((v_row.payload->>'score')::int, 0);
  v_shots := COALESCE((v_row.payload->>'shots')::int, 0);

  IF v_shots >= 120 THEN
    RAISE EXCEPTION 'Shot limit reached for this session';
  END IF;

  IF v_row.payload->>'last_shot_at' IS NOT NULL THEN
    v_elapsed := EXTRACT(EPOCH FROM (now() - (v_row.payload->>'last_shot_at')::timestamptz));
    IF v_elapsed < 0.35 THEN
      RAISE EXCEPTION 'Shooting too fast';
    END IF;
  END IF;

  v_roll := random();
  v_hit := v_roll < (0.15 + v_power * 0.07 - abs(v_lane - 4) * 0.02);
  IF v_hit THEN
    v_points := v_power + CASE WHEN v_lane = 4 THEN 3 ELSE 0 END;
  END IF;

  v_score := v_score + v_points;
  v_shots := v_shots + 1;

  IF v_score >= v_target THEN
    v_finished := true;
    v_award := LEAST(45, GREATEST(25, v_target / 2 + 5));
  END IF;

  IF v_finished THEN
    PERFORM set_config('app.bypass_guard', 'on', true);
    UPDATE public.user_profiles
    SET points_balance = COALESCE(points_balance, 0) + v_award,
        total_points_earned = COALESCE(total_points_earned, 0) + v_award,
        updated_date = now()
    WHERE id = v_user
    RETURNING points_balance INTO v_balance;
    PERFORM set_config('app.bypass_guard', 'off', true);

    INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
    VALUES (v_user, v_award, 'kulki_solo', 'Kulki solo: ' || v_score || ' pkt', p_session_id::text, v_balance);

    INSERT INTO public.game_scores (user_id, game_type, score, points_earned, created_by)
    VALUES (v_user, 'kulki_solo', v_score, v_award, v_user);

    UPDATE public.solo_game_sessions
    SET claimed = true,
        points_awarded = v_award,
        payload = v_row.payload || jsonb_build_object(
          'score', v_score, 'shots', v_shots, 'last_shot_at', now(), 'finished', true
        )
    WHERE id = p_session_id;
  ELSE
    UPDATE public.solo_game_sessions
    SET payload = v_row.payload || jsonb_build_object(
      'score', v_score, 'shots', v_shots, 'last_shot_at', now()
    )
    WHERE id = p_session_id;
  END IF;

  RETURN jsonb_build_object(
    'hit', v_hit,
    'points', v_points,
    'score', v_score,
    'target', v_target,
    'finished', v_finished,
    'netpunkty', v_award,
    'balance_after', v_balance
  );
END;
$fn$;

-- Tylko przez kulki_solo_shot (nie claim_solo_game_reward).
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

  IF v_game_type IN ('wheel', 'scratch', 'quiz', 'snake', 'kulki_solo') THEN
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
  VALUES (v_user, v_game_type, COALESCE(p_score, 0), v_points, v_user);

  RETURN jsonb_build_object('points', v_points, 'balance_after', v_balance_after);
END;
$fn$;

REVOKE ALL ON FUNCTION public.start_kulki_solo_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_kulki_solo_session() TO authenticated;
REVOKE ALL ON FUNCTION public.kulki_solo_shot(uuid, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kulki_solo_shot(uuid, int, int) TO authenticated;