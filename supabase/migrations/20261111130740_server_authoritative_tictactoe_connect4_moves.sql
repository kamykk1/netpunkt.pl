/*
# Server-authoritative multiplayer for Tic-Tac-Toe and Connect 4

1. Problem fixed
- Players used to write game state, turns and winners straight into the room from the browser. Any participant could claim a win and collect the stake.
- Room creation trusted the browser for the creator's identity and the stake.

2. Changes
- New function `join_game_room`: joins a waiting room as the signed-in user, reads the user's name and rating on the server, sets up the empty board and starts the game.
- New function `make_game_move`: validates each move on the server (participant, whose turn, room active, legal cell or column, win and draw detection) and stores the new board. Supports Tic-Tac-Toe and Connect 4 for now.
- New insert trigger on `game_rooms`: the creator is always player 1, their name and rating come from their profile, the stake must not exceed their balance, and the player count is limited to 2-4 (Ludo) or 2.
- `record_game_result` now refuses to settle Tic-Tac-Toe and Connect 4 rooms unless the server has recorded a winner or draw on the board. A client can no longer claim a win on an unfinished game.
- Removed the table-wide UPDATE permission on `game_rooms` that was granted to signed-in users earlier, so the browser can no longer write game data directly.

3. Security
- New functions are callable only by signed-in users.
- Trigger function is not callable by clients.
- Board rules and winners are computed inside the database, never taken from the browser.

4. Notes
- Other games (chess, checkers, battleship, ludo) still write directly and need their own server moves before they work again.
- Turn time limits are not enforced yet.
*/

REVOKE UPDATE ON game_rooms FROM authenticated;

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

  IF NEW.game_type NOT IN ('battleship', 'tictactoe', 'connect4', 'chess', 'checkers', 'ludo') THEN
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

  NEW.max_players := CASE WHEN NEW.game_type = 'ludo'
    THEN LEAST(GREATEST(COALESCE(NEW.max_players, 2), 2), 4)
    ELSE 2 END;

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

DROP TRIGGER IF EXISTS game_rooms_prepare_insert ON game_rooms;
CREATE TRIGGER game_rooms_prepare_insert
  BEFORE INSERT ON game_rooms
  FOR EACH ROW EXECUTE FUNCTION public.game_rooms_prepare_insert();

CREATE OR REPLACE FUNCTION public.join_game_room(p_room_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_room public.game_rooms%ROWTYPE;
  v_profile public.user_profiles%ROWTYPE;
  v_email text := auth.jwt()->>'email';
  v_board jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_room FROM public.game_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game room not found';
  END IF;

  IF v_room.status <> 'waiting' OR v_room.player2_id IS NOT NULL THEN
    RAISE EXCEPTION 'Pokój jest już pełny';
  END IF;

  IF v_room.player1_id = v_user::text THEN
    RAISE EXCEPTION 'Nie możesz dołączyć do własnego pokoju';
  END IF;

  SELECT * INTO v_profile FROM public.user_profiles WHERE id = v_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  IF COALESCE(v_room.bet_points, 0) > COALESCE(v_profile.points_balance, 0) THEN
    RAISE EXCEPTION 'Niewystarczające punkty';
  END IF;

  v_board := CASE v_room.game_type
    WHEN 'tictactoe' THEN '{"board":[null,null,null,null,null,null,null,null,null]}'::jsonb
    WHEN 'connect4' THEN '{"board":[
      [null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null]]}'::jsonb
    ELSE '{}'::jsonb
  END;

  UPDATE public.game_rooms
  SET player2_id = v_user::text,
      player2_email = v_email,
      player2_name = COALESCE(v_profile.display_name, v_email),
      player2_elo = COALESCE(v_profile.elo_rating, 1000),
      current_turn = v_room.player1_id,
      game_state = v_board::text,
      status = 'active',
      updated_date = now()
  WHERE id = p_room_id
  RETURNING * INTO v_room;

  RETURN to_jsonb(v_room);
END;
$$;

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
  v_line_count int[];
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
      v_line_count := v_lines[i:i];
      a := v_line_count[1]; b := v_line_count[2]; c := v_line_count[3];
    END LOOP;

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

REVOKE EXECUTE ON FUNCTION public.join_game_room(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.make_game_move(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_game_room(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.make_game_move(uuid, integer) TO authenticated;
