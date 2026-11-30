-- Wheel: enforce the real cooldown server-side (was 30s shared with other games)
-- and record balance_after on every history insert so the saldo shows.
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

SELECT points_balance, total_points_earned INTO v_profile
FROM public.user_profiles WHERE id = v_user;
IF NOT FOUND THEN
RAISE EXCEPTION 'Profile not found';
END IF;

IF v_game_type = 'wheel' THEN
  v_min_interval := make_interval(hours => GREATEST(1, COALESCE(
    (SELECT NULLIF(regexp_replace(setting_value, '\D', '', 'g'), '')::int FROM public.site_settings WHERE setting_key = 'wheel_cooldown_hours' LIMIT 1),
    24)));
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
WHEN 'scratch' THEN
v_points := LEAST(GREATEST(0, p_score), 500);
v_description := 'Zdrapka';
WHEN 'wheel' THEN
v_points := LEAST(GREATEST(0, p_score), 500);
v_description := 'Kolo fortuny';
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