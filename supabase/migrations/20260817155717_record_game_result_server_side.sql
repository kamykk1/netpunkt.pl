/*
  # F7 + F8 — settle multiplayer games server-side

  `record_game_result` is the only way a match result reaches the database from
  the browser. It claims the room atomically (status 'active' -> 'finished'), so
  a result can be recorded at most once per room, then transfers the stake from
  the loser to the winner, recomputes both ELO ratings and increments both
  players' game counters. The browser can no longer credit itself points or
  write its own rating.
*/

CREATE OR REPLACE FUNCTION public.record_game_result(
  p_room_id uuid,
  p_won     boolean,
  p_draw    boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user      uuid := auth.uid();
  v_room      public.game_rooms;
  v_p1        uuid;
  v_p2        uuid;
  v_me        uuid;
  v_opp       uuid;
  v_bet       numeric;
  v_ranked    boolean;
  v_winner    uuid;
  v_loser     uuid;
  v_my_elo    numeric;
  v_opp_elo   numeric;
  v_my_score  numeric;
  v_my_new    numeric;
  v_opp_new   numeric;
  v_my_change numeric := 0;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  SELECT * INTO v_room FROM public.game_rooms WHERE id = p_room_id;
  IF v_room.id IS NULL THEN
    RAISE EXCEPTION 'Game room not found.';
  END IF;

  BEGIN
    v_p1 := NULLIF(v_room.player1_id, '')::uuid;
    v_p2 := NULLIF(v_room.player2_id, '')::uuid;
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'Game room is malformed.';
  END;

  IF v_user IS DISTINCT FROM v_p1 AND v_user IS DISTINCT FROM v_p2 THEN
    RAISE EXCEPTION 'You are not a player in this game.';
  END IF;

  v_me  := v_user;
  v_opp := CASE WHEN v_user = v_p1 THEN v_p2 ELSE v_p1 END;
  v_bet := GREATEST(0, floor(COALESCE(v_room.bet_points, 0)));
  v_ranked := COALESCE(v_room.game_mode, 'classic') = 'ranked';

  IF p_draw THEN
    v_winner := NULL; v_loser := NULL;
  ELSIF p_won THEN
    v_winner := v_me;  v_loser := v_opp;
  ELSE
    v_winner := v_opp; v_loser := v_me;
  END IF;

  -- Atomic single claim: only the first caller settles this room.
  UPDATE public.game_rooms
     SET status = 'finished',
         winner_id = v_winner::text,
         updated_date = now()
   WHERE id = p_room_id
     AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This game has already been settled.';
  END IF;

  -- Stake transfer: the loser pays, the winner receives. A draw moves nothing.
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
  END IF;

  -- Game counters for both players.
  PERFORM set_config('app.bypass_guard', 'on', true);
  UPDATE public.user_profiles
     SET games_played = COALESCE(games_played, 0) + 1,
         games_won = COALESCE(games_won, 0) + CASE WHEN id = v_winner THEN 1 ELSE 0 END,
         updated_date = now()
   WHERE id IN (v_p1, v_p2) AND id IS NOT NULL;

  -- ELO, computed here from the stored ratings.
  IF v_ranked AND v_opp IS NOT NULL THEN
    SELECT COALESCE(elo_rating, 1000) INTO v_my_elo  FROM public.user_profiles WHERE id = v_me;
    SELECT COALESCE(elo_rating, 1000) INTO v_opp_elo FROM public.user_profiles WHERE id = v_opp;
    v_my_score := CASE WHEN p_draw THEN 0.5 WHEN v_winner = v_me THEN 1 ELSE 0 END;

    v_my_new  := round(v_my_elo  + 32 * (v_my_score - (1 / (1 + power(10, (v_opp_elo - v_my_elo) / 400)))));
    v_opp_new := round(v_opp_elo + 32 * ((1 - v_my_score) - (1 / (1 + power(10, (v_my_elo - v_opp_elo) / 400)))));
    v_my_new  := GREATEST(0, v_my_new);
    v_opp_new := GREATEST(0, v_opp_new);
    v_my_change := v_my_new - v_my_elo;

    PERFORM set_config('app.bypass_guard', 'on', true);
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

    INSERT INTO public.elo_history (user_id, elo_before, elo_after, change, game_type, opponent_id, result)
    VALUES
      (v_me,  v_my_elo,  v_my_new,  v_my_new - v_my_elo,   v_room.game_type, v_opp::text,
       CASE WHEN p_draw THEN 'draw' WHEN v_winner = v_me THEN 'win' ELSE 'loss' END),
      (v_opp, v_opp_elo, v_opp_new, v_opp_new - v_opp_elo, v_room.game_type, v_me::text,
       CASE WHEN p_draw THEN 'draw' WHEN v_winner = v_opp THEN 'win' ELSE 'loss' END);
  END IF;

  RETURN jsonb_build_object(
    'result', CASE WHEN p_draw THEN 'draw' WHEN v_winner = v_me THEN 'win' ELSE 'loss' END,
    'elo_change', v_my_change,
    'stake', v_bet
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.record_game_result(uuid, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_game_result(uuid, boolean, boolean) TO authenticated;
