-- Rozszerzenie whitelisty typów gier (literaki, domino, tysiąc, gomoku, reversi) + mapowanie settle.

CREATE OR REPLACE FUNCTION public.game_rooms_prepare_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_profile public.user_profiles%ROWTYPE;
  v_email text := auth.jwt()->>'email';
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_profile FROM public.user_profiles WHERE id = v_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  IF NEW.game_type NOT IN (
    'battleship', 'tictactoe', 'connect4', 'chess', 'checkers', 'ludo',
    'literaki', 'domino', 'tysiac', 'gomoku', 'reversi'
  ) THEN
    RAISE EXCEPTION 'Unknown game type';
  END IF;

  IF COALESCE(NEW.game_mode, 'classic') NOT IN ('classic', 'point_duel', 'ranked') THEN
    RAISE EXCEPTION 'Unknown game mode';
  END IF;

  IF COALESCE(NEW.bet_points, 0) < 0 THEN
    RAISE EXCEPTION 'Stake cannot be negative';
  END IF;

  IF COALESCE(NEW.bet_points, 0) > COALESCE(v_profile.points_balance, 0) THEN
    RAISE EXCEPTION 'Niewystarczające punkty';
  END IF;

  NEW.max_players := CASE
    WHEN NEW.game_type = 'ludo' THEN LEAST(GREATEST(COALESCE(NEW.max_players, 2), 2), 4)
    WHEN NEW.game_type = 'tysiac' THEN 3
    ELSE 2
  END;

  NEW.created_by := v_user;
  NEW.player1_id := v_user::text;
  NEW.player1_email := v_email;
  NEW.player1_name := COALESCE(v_profile.display_name, v_email);
  NEW.player1_elo := COALESCE(v_profile.elo_rating, 1000);
  NEW.player2_id := NULL;
  NEW.player2_email := NULL;
  NEW.player2_name := NULL;
  NEW.player2_elo := NULL;
  NEW.status := 'waiting';
  NEW.winner_id := NULL;
  NEW.current_turn := NULL;
  NEW.game_state := NULL;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.game_rooms_prepare_insert() FROM PUBLIC, anon, authenticated;

-- Etykiety Gomoku / Reversi w rozliczeniu (reszta funkcji bez zmian).
CREATE OR REPLACE FUNCTION public.settle_game_room(p_room_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_user uuid := auth.uid();
v_room public.game_rooms%ROWTYPE;
v_p1 uuid;
v_p2 uuid;
v_opp uuid;
v_winner uuid;
v_loser uuid;
v_bet numeric;
v_ranked boolean;
v_my_elo numeric;
v_opp_elo numeric;
v_my_score numeric;
v_my_new numeric;
v_opp_new numeric;
v_game_name text;
v_points_delta integer := 0;
BEGIN
IF v_user IS NULL THEN
RAISE EXCEPTION 'Not authenticated';
END IF;

SELECT * INTO v_room FROM public.game_rooms WHERE id = p_room_id FOR UPDATE;
IF NOT FOUND THEN
RAISE EXCEPTION 'Game room not found';
END IF;

v_p1 := NULLIF(v_room.player1_id, '')::uuid;
v_p2 := NULLIF(v_room.player2_id, '')::uuid;

IF v_user IS DISTINCT FROM v_p1 AND v_user IS DISTINCT FROM v_p2 THEN
RAISE EXCEPTION 'You are not a participant in this game';
END IF;

IF v_room.status <> 'finished' THEN
RAISE EXCEPTION 'Game is not finished';
END IF;

IF v_room.settled_at IS NOT NULL THEN
SELECT COALESCE(SUM(amount), 0)::integer INTO v_points_delta
FROM public.points_history
WHERE user_id = v_user AND reference_id = p_room_id::text
AND type IN ('game_win', 'game_loss');
RETURN jsonb_build_object('already_settled', true, 'elo_change', 0, 'points_delta', v_points_delta);
END IF;

UPDATE public.game_rooms SET settled_at = now() WHERE id = p_room_id;

v_winner := NULLIF(v_room.winner_id, '')::uuid;
v_opp := CASE WHEN v_user = v_p1 THEN v_p2 ELSE v_p1 END;
v_loser := CASE WHEN v_winner IS NULL THEN NULL WHEN v_winner = v_p1 THEN v_p2 ELSE v_p1 END;
v_bet := GREATEST(0, floor(COALESCE(v_room.bet_points, 0)));
v_ranked := COALESCE(v_room.game_mode, 'classic') = 'ranked';
v_game_name := CASE v_room.game_type
WHEN 'battleship' THEN 'Okręty'
WHEN 'tictactoe'  THEN 'Kółko i Krzyżyk'
WHEN 'connect4'   THEN 'Cztery w rzędzie'
WHEN 'chess'      THEN 'Szachy'
WHEN 'checkers'   THEN 'Warcaby'
WHEN 'ludo'       THEN 'Chińczyk'
WHEN 'literaki'   THEN 'Literaki'
WHEN 'domino'     THEN 'Domino'
WHEN 'tysiac'     THEN 'Tysiąc'
WHEN 'gomoku'     THEN 'Gomoku'
WHEN 'reversi'    THEN 'Reversi'
ELSE COALESCE(v_room.game_type, 'Gry online')
END;

IF v_winner IS NOT NULL AND v_loser IS NOT NULL THEN
v_points_delta := CASE WHEN v_winner = v_user THEN v_bet ELSE -v_bet END;
END IF;

IF v_bet > 0 AND v_winner IS NOT NULL AND v_loser IS NOT NULL THEN
PERFORM set_config('app.bypass_guard', 'on', true);
UPDATE public.user_profiles
SET points_balance = GREATEST(0, COALESCE(points_balance, 0) - v_bet),
updated_date = now()
WHERE id = v_loser;
INSERT INTO public.points_history (user_id, amount, type, description, reference_id)
VALUES (v_loser, -v_bet, 'game_loss', 'Przegrana w grze: ' || v_game_name, p_room_id::text);
PERFORM public.award_points_for_user(v_winner, v_bet, 'game_win', 'Wygrana w grze: ' || v_game_name, p_room_id::text);
PERFORM set_config('app.bypass_guard', 'off', true);
END IF;

UPDATE public.user_profiles
SET games_played = COALESCE(games_played, 0) + 1, updated_date = now()
WHERE id IN (v_p1, v_p2);

IF v_winner IS NOT NULL THEN
UPDATE public.user_profiles
SET games_won = COALESCE(games_won, 0) + 1, updated_date = now()
WHERE id = v_winner;
END IF;

IF v_ranked AND v_opp IS NOT NULL THEN
SELECT COALESCE(elo_rating, 1000) INTO v_my_elo FROM public.user_profiles WHERE id = v_user;
SELECT COALESCE(elo_rating, 1000) INTO v_opp_elo FROM public.user_profiles WHERE id = v_opp;
v_my_score := CASE WHEN v_winner IS NULL THEN 0.5 WHEN v_winner = v_user THEN 1 ELSE 0 END;
v_my_new  := GREATEST(0, round(v_my_elo  + 32 * (v_my_score - (1 / (1 + power(10, (v_opp_elo - v_my_elo) / 400))))));
v_opp_new := GREATEST(0, round(v_opp_elo + 32 * ((1 - v_my_score) - (1 / (1 + power(10, (v_my_elo - v_opp_elo) / 400))))));

UPDATE public.user_profiles
SET elo_rating = v_my_new, season_peak_elo = GREATEST(COALESCE(season_peak_elo, 0), v_my_new), updated_date = now()
WHERE id = v_user;
UPDATE public.user_profiles
SET elo_rating = v_opp_new, season_peak_elo = GREATEST(COALESCE(season_peak_elo, 0), v_opp_new), updated_date = now()
WHERE id = v_opp;

INSERT INTO public.elo_history (user_id, elo_before, elo_after, change, game_type, opponent_id, result, created_by)
VALUES (v_user, v_my_elo, v_my_new, v_my_new - v_my_elo, v_room.game_type, v_opp,
CASE WHEN v_winner IS NULL THEN 'draw' WHEN v_winner = v_user THEN 'win' ELSE 'loss' END, v_user);
INSERT INTO public.elo_history (user_id, elo_before, elo_after, change, game_type, opponent_id, result, created_by)
VALUES (v_opp, v_opp_elo, v_opp_new, v_opp_new - v_opp_elo, v_room.game_type, v_user,
CASE WHEN v_winner IS NULL THEN 'draw' WHEN v_winner = v_opp THEN 'win' ELSE 'loss' END, v_user);
END IF;

RETURN jsonb_build_object(
'winner', v_winner,
'elo_change', CASE WHEN v_ranked AND v_opp IS NOT NULL THEN (v_my_new - v_my_elo) ELSE 0 END,
'points_delta', v_points_delta
);
END;
$function$;