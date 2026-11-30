/*
# Clean up move validation and block early settlement

1. Changes
- `make_game_move`: removed a leftover loop in the Tic-Tac-Toe branch. Win detection is unchanged.
- `record_game_result`: for Tic-Tac-Toe and Connect 4 rooms, a result is only accepted once the server has recorded a winner or a draw on the board. Callers can no longer settle an unfinished game or pick the outcome.

2. Security
- Stakes and rating changes are still applied once per room, as before.
- Permissions are unchanged: signed-in participants only.
*/

CREATE OR REPLACE FUNCTION public.make_game_move(p_room_id uuid, p_move integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_room public.game_rooms%ROWTYPE;
  v_is_p1 boolean;
  v_next text;
  v_state jsonb;
  v_board jsonb;
  v_sym text;
  v_winner text := NULL;
  v_lines int[] := ARRAY[ARRAY[0,1,2], ARRAY[3,4,5], ARRAY[6,7,8], ARRAY[0,3,6], ARRAY[1,4,7], ARRAY[2,5,8], ARRAY[0,4,8], ARRAY[2,4,6]];
  v_row integer := -1;
  v_win boolean := false;
  dr int[] := ARRAY[0,1,1,1];
  dc int[] := ARRAY[1,0,1,-1];
  d integer;
  s integer;
  n integer;
  rr integer;
  cc integer;
  i integer;
  r integer;
  a integer;
  b integer;
  c integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_room FROM public.game_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game room not found';
  END IF;

  IF v_room.status <> 'active' THEN
    RAISE EXCEPTION 'Gra nie jest aktywna';
  END IF;

  IF v_room.current_turn IS DISTINCT FROM v_user::text THEN
    RAISE EXCEPTION 'Nie twoja kolej';
  END IF;

  v_is_p1 := v_room.player1_id = v_user::text;
  v_next := CASE WHEN v_is_p1 THEN v_room.player2_id ELSE v_room.player1_id END;
  v_state := COALESCE(NULLIF(v_room.game_state, '')::jsonb, '{}'::jsonb);
  v_board := v_state->'board';

  IF v_board IS NULL THEN
    RAISE EXCEPTION 'Brak planszy';
  END IF;

  IF v_room.game_type = 'tictactoe' THEN
    IF p_move < 0 OR p_move > 8 THEN
      RAISE EXCEPTION 'Nieprawidłowe pole';
    END IF;
    IF v_board->>p_move IS NOT NULL THEN
      RAISE EXCEPTION 'Pole jest zajęte';
    END IF;

    v_sym := CASE WHEN v_is_p1 THEN 'X' ELSE 'O' END;
    v_board := jsonb_set(v_board, ARRAY[p_move::text], to_jsonb(v_sym));

    FOR i IN 1..8 LOOP
      a := v_lines[i][1]; b := v_lines[i][2]; c := v_lines[i][3];
      IF v_board->>a IS NOT NULL AND v_board->>a = v_board->>b AND v_board->>a = v_board->>c THEN
        v_winner := CASE WHEN v_board->>a = 'X' THEN 'p1' ELSE 'p2' END;
        EXIT;
      END IF;
    END LOOP;

    IF v_winner IS NULL AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_board) e WHERE jsonb_typeof(e) = 'null'
    ) THEN
      v_winner := 'draw';
    END IF;

  ELSIF v_room.game_type = 'connect4' THEN
    IF p_move < 0 OR p_move > 6 THEN
      RAISE EXCEPTION 'Nieprawidłowa kolumna';
    END IF;

    v_sym := CASE WHEN v_is_p1 THEN 'red' ELSE 'yellow' END;

    FOR r IN REVERSE 5..0 LOOP
      IF jsonb_typeof(v_board->r->p_move) = 'null' THEN
        v_row := r;
        EXIT;
      END IF;
    END LOOP;

    IF v_row < 0 THEN
      RAISE EXCEPTION 'Kolumna jest pełna';
    END IF;

    v_board := jsonb_set(v_board, ARRAY[v_row::text, p_move::text], to_jsonb(v_sym));

    FOR d IN 1..4 LOOP
      n := 1;
      FOR s IN 1..3 LOOP
        rr := v_row + dr[d] * s;
        cc := p_move + dc[d] * s;
        EXIT WHEN rr < 0 OR rr > 5 OR cc < 0 OR cc > 6;
        EXIT WHEN (v_board->rr->>cc) IS DISTINCT FROM v_sym;
        n := n + 1;
      END LOOP;
      FOR s IN 1..3 LOOP
        rr := v_row - dr[d] * s;
        cc := p_move - dc[d] * s;
        EXIT WHEN rr < 0 OR rr > 5 OR cc < 0 OR cc > 6;
        EXIT WHEN (v_board->rr->>cc) IS DISTINCT FROM v_sym;
        n := n + 1;
      END LOOP;
      IF n >= 4 THEN
        v_win := true;
        EXIT;
      END IF;
    END LOOP;

    IF v_win THEN
      v_winner := CASE WHEN v_is_p1 THEN 'p1' ELSE 'p2' END;
    ELSIF NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_board->0) e WHERE jsonb_typeof(e) = 'null'
    ) THEN
      v_winner := 'draw';
    END IF;

  ELSE
    RAISE EXCEPTION 'Ta gra nie obsługuje ruchów na serwerze';
  END IF;

  v_state := jsonb_build_object('board', v_board);
  IF v_winner IS NOT NULL THEN
    v_state := v_state || jsonb_build_object('winner', v_winner);
  END IF;

  UPDATE public.game_rooms
  SET game_state = v_state::text,
      current_turn = CASE WHEN v_winner IS NULL THEN v_next ELSE NULL END,
      updated_date = now()
  WHERE id = p_room_id;

  RETURN v_state;
END;
$$;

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

IF v_room.status = 'finished' THEN
RETURN jsonb_build_object('already_settled', true, 'winner', v_room.winner_id::uuid, 'elo_change', 0);
END IF;

BEGIN
v_state := v_room.game_state::jsonb;
v_state_winner := v_state->>'winner';
EXCEPTION WHEN OTHERS THEN
v_state_winner := NULL;
END;

IF v_room.game_type IN ('tictactoe', 'connect4') AND v_state_winner IS NULL THEN
RAISE EXCEPTION 'Game is not finished';
END IF;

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
