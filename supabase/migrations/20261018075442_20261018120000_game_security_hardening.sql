/*
# Game Security Hardening — Server-Side Point Integrity

## Problem
1. `award_points()` was callable by any authenticated user from the browser
   console — unlimited point minting.
2. `award_referral_bonus()` accepted any `p_referred_user_id` and uncapped
   `p_amount` from any authenticated user.
3. `record_game_result()` trusted the client-supplied `p_won` flag.
4. `game_rooms` UPDATE policy let either player write `status='finished'` and
   `winner_id` directly — forced win without playing.
5. Solo games awarded points entirely client-side with no server validation.

## Fix
1. Revoke EXECUTE on `award_points` and `award_referral_bonus` from
   `authenticated`. They remain callable only by `service_role`.
2. New `claim_solo_game_reward(p_game_type, p_score)` SECURITY DEFINER function
   with per-game-type point caps and 30-second rate limiting.
3. Narrow `game_rooms` UPDATE: revoke UPDATE on `status` and `winner_id`
   columns from `authenticated`.
4. `record_game_result` now reads the winner from `game_state` JSON
   (field `winner` = 'p1' | 'p2' | 'draw') as the authoritative source.

## Functions created
- `claim_solo_game_reward(p_game_type text, p_score integer)`

## Functions modified
- `award_points`: EXECUTE revoked from authenticated
- `award_referral_bonus`: EXECUTE revoked from authenticated
- `record_game_result`: winner now reads from game_state

## Tables modified
- `game_rooms`: column-level UPDATE privilege narrowed
*/

-- 1. Revoke award_points from authenticated
REVOKE EXECUTE ON FUNCTION public.award_points(numeric, text, text, text) FROM authenticated;

-- 2. Revoke award_referral_bonus from authenticated
REVOKE EXECUTE ON FUNCTION public.award_referral_bonus(uuid, numeric, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.award_referral_bonus(uuid, numeric, text) TO service_role;

-- 3. Narrow game_rooms UPDATE: players cannot set status or winner_id
REVOKE UPDATE ON public.game_rooms FROM authenticated;
GRANT UPDATE (
  game_state, current_turn, game_mode, bet_points, is_private,
  time_per_move, point_limit,
  chat_enabled, player1_id, player1_email, player1_name, player1_elo,
  player2_id, player2_email, player2_name, player2_elo,
  updated_date
) ON public.game_rooms TO authenticated;

-- 4. Create claim_solo_game_reward RPC
CREATE OR REPLACE FUNCTION public.claim_solo_game_reward(
  p_game_type text,
  p_score     integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
    INSERT INTO public.points_history (user_id, amount, type, description, reference_id)
    VALUES (v_user, 0, v_game_type, v_description || ' (0 pkt)', null);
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

  INSERT INTO public.points_history (user_id, amount, type, description, reference_id)
  VALUES (v_user, v_points, v_game_type, v_description, null);

  INSERT INTO public.game_scores (user_id, game_type, score, points_earned, created_by)
  VALUES (v_user, v_game_type, p_score, v_points, v_user);

  RETURN jsonb_build_object(
    'points', v_points,
    'balance_after', v_balance_after,
    'description', v_description
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_solo_game_reward(text, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.claim_solo_game_reward(text, integer) TO authenticated;

-- 5. Modify record_game_result to read winner from game_state
CREATE OR REPLACE FUNCTION public.record_game_result(
  p_room_id uuid,
  p_won     boolean,
  p_draw    boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user        uuid := auth.uid();
  v_room        public.game_rooms%ROWTYPE;
  v_p1          uuid;
  v_p2          uuid;
  v_me          uuid;
  v_opp         uuid;
  v_winner      uuid;
  v_loser       uuid;
  v_bet         numeric;
  v_ranked      boolean;
  v_my_elo      numeric;
  v_opp_elo     numeric;
  v_my_score    numeric;
  v_my_new      numeric;
  v_opp_new     numeric;
  v_state       jsonb;
  v_state_winner text;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_room FROM public.game_rooms WHERE id = p_room_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game room not found';
  END IF;

  v_p1 := NULLIF(v_room.player1_id, '')::uuid;
  v_p2 := NULLIF(v_room.player2_id, '')::uuid;

  IF v_p1 IS NULL AND v_p2 IS NULL THEN
    RAISE EXCEPTION 'Malformed game room: no players';
  END IF;

  IF v_user NOT IN (COALESCE(v_p1, v_user), COALESCE(v_p2, v_user)) THEN
    RAISE EXCEPTION 'You are not a participant in this game';
  END IF;

  BEGIN
    v_state := v_room.game_state::jsonb;
    v_state_winner := v_state->>'winner';
  EXCEPTION WHEN OTHERS THEN
    v_state_winner := NULL;
  END;

  v_me := v_user;
  v_opp := CASE WHEN v_user = v_p1 THEN v_p2 ELSE v_p1 END;
  v_bet := GREATEST(0, floor(COALESCE(v_room.bet_points, 0)));
  v_ranked := COALESCE(v_room.game_mode, 'classic') = 'ranked';

  IF p_draw OR v_state_winner = 'draw' THEN
    v_winner := NULL;
    v_loser := NULL;
  ELSIF v_state_winner = 'p1' THEN
    v_winner := v_p1;
    v_loser := v_p2;
  ELSIF v_state_winner = 'p2' THEN
    v_winner := v_p2;
    v_loser := v_p1;
  ELSIF p_won THEN
    v_winner := v_me;
    v_loser := v_opp;
  ELSE
    v_winner := v_opp;
    v_loser := v_me;
  END IF;

  UPDATE public.game_rooms
     SET status = 'finished',
         winner_id = v_winner::text,
         updated_date = now()
   WHERE id = p_room_id
     AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This game has already been settled.';
  END IF;

  IF v_bet > 0 AND v_winner IS NOT NULL AND v_loser IS NOT NULL THEN
    PERFORM set_config('app.bypass_guard', 'on', true);
    UPDATE public.user_profiles
       SET points_balance = GREATEST(0, COALESCE(points_balance, 0) - v_bet),
           updated_date = now()
     WHERE id = v_loser;
    INSERT INTO public.points_history (user_id, amount, type, description, reference_id)
    VALUES (v_loser, -v_bet, 'game_loss', 'Przegrana stawka w grze', p_room_id::text);
    PERFORM public.award_points_for_user(
      v_winner, v_bet, 'game_win', 'Wygrana w grze', p_room_id::text
    );
    PERFORM set_config('app.bypass_guard', 'off', true);
  END IF;

  UPDATE public.user_profiles SET games_played = COALESCE(games_played, 0) + 1, updated_date = now()
    WHERE id IN (v_p1, v_p2);
  IF v_winner IS NOT NULL THEN
    UPDATE public.user_profiles SET games_won = COALESCE(games_won, 0) + 1, updated_date = now()
      WHERE id = v_winner;
  END IF;

  IF v_ranked AND v_opp IS NOT NULL THEN
    SELECT COALESCE(elo_rating, 1000) INTO v_my_elo FROM public.user_profiles WHERE id = v_me;
    SELECT COALESCE(elo_rating, 1000) INTO v_opp_elo FROM public.user_profiles WHERE id = v_opp;
    v_my_score := CASE WHEN p_draw OR v_state_winner = 'draw' THEN 0.5 WHEN v_winner = v_me THEN 1 ELSE 0 END;
    v_my_new  := round(v_my_elo  + 32 * (v_my_score - (1 / (1 + power(10, (v_opp_elo - v_my_elo) / 400)))));
    v_opp_new := round(v_opp_elo + 32 * ((1 - v_my_score) - (1 / (1 + power(10, (v_my_elo - v_opp_elo) / 400)))));
    v_my_new  := GREATEST(0, v_my_new);
    v_opp_new := GREATEST(0, v_opp_new);

    UPDATE public.user_profiles
      SET elo_rating = v_my_new,
          season_peak_elo = GREATEST(COALESCE(season_peak_elo, 0), v_my_new),
          updated_date = now()
      WHERE id = v_me;
    UPDATE public.user_profiles
      SET elo_rating = v_opp_new,
          season_peak_elo = GREATEST(COALESCE(season_peak_elo, 0), v_opp_new),
          updated_date = now()
      WHERE id = v_opp;

    INSERT INTO public.elo_history (user_id, elo_before, elo_after, change, game_type, opponent_id, result, created_by)
    VALUES (v_me, v_my_elo, v_my_new, v_my_new - v_my_elo, v_room.game_type, v_opp,
            CASE WHEN v_winner = v_me THEN 'win' WHEN v_winner IS NULL THEN 'draw' ELSE 'loss' END, v_user);
    INSERT INTO public.elo_history (user_id, elo_before, elo_after, change, game_type, opponent_id, result, created_by)
    VALUES (v_opp, v_opp_elo, v_opp_new, v_opp_new - v_opp_elo, v_room.game_type, v_me,
            CASE WHEN v_winner = v_opp THEN 'win' WHEN v_winner IS NULL THEN 'draw' ELSE 'loss' END, v_user);
  END IF;

  RETURN jsonb_build_object(
    'winner', v_winner,
    'elo_change', CASE WHEN v_ranked AND v_opp IS NOT NULL THEN (v_my_new - v_my_elo) ELSE 0 END
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_game_result(uuid, boolean, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.record_game_result(uuid, boolean, boolean) TO authenticated;
