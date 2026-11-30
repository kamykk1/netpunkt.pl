/*
# Fix record_game_result: handle already-settled games gracefully

## Problem
When a multiplayer game ends, both the winner and loser call `record_game_result`.
The winner's call succeeds (sets status='finished'). The loser's call raises
'This game has already been settled.' which shows an error toast on the loser's screen.

## Fix
Instead of raising an exception when the game is already finished, return a neutral
result indicating the game was already settled. This way the second caller (the loser)
gets a silent success response instead of an error.
*/

CREATE OR REPLACE FUNCTION public.record_game_result(p_room_id uuid, p_won boolean, p_draw boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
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

  -- If already finished, return gracefully without erroring
  IF v_room.status = 'finished' THEN
    RETURN jsonb_build_object('already_settled', true, 'winner', v_room.winner_id::uuid, 'elo_change', 0);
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
    RETURN jsonb_build_object('already_settled', true, 'winner', v_room.winner_id::uuid, 'elo_change', 0);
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
