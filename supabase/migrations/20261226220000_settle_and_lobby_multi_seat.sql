-- Rozliczenie i lobby dla gier 3–4 os. (wymaga …26210000).

DROP FUNCTION IF EXISTS public.list_public_waiting_game_rooms(int);

CREATE FUNCTION public.list_public_waiting_game_rooms(p_limit int DEFAULT 40)
RETURNS TABLE (
  id uuid,
  game_type text,
  game_mode text,
  player1_id text,
  player1_name text,
  player2_id text,
  player2_name text,
  player1_login text,
  player2_login text,
  status text,
  winner_id text,
  bet_points numeric,
  current_turn text,
  chat_enabled boolean,
  is_private boolean,
  time_per_move integer,
  point_limit numeric,
  player1_elo numeric,
  player2_elo numeric,
  max_players integer,
  seated_players integer,
  created_by uuid,
  created_date timestamptz,
  updated_date timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    gr.id,
    gr.game_type,
    gr.game_mode,
    gr.player1_id,
    gr.player1_name,
    gr.player2_id,
    gr.player2_name,
    NULL::text AS player1_login,
    NULL::text AS player2_login,
    gr.status,
    gr.winner_id,
    gr.bet_points,
    gr.current_turn,
    gr.chat_enabled,
    gr.is_private,
    gr.time_per_move,
    gr.point_limit,
    gr.player1_elo,
    gr.player2_elo,
    gr.max_players,
    COALESCE(
      NULLIF(jsonb_array_length(COALESCE(NULLIF(btrim(gr.game_state), '')::jsonb->'players', '[]'::jsonb)), 0),
      CASE WHEN gr.player2_id IS NOT NULL AND btrim(gr.player2_id) <> '' THEN 2 ELSE 1 END
    )::integer AS seated_players,
    gr.created_by,
    gr.created_date,
    gr.updated_date
  FROM public.game_rooms gr
  WHERE gr.status = 'waiting'
    AND COALESCE(gr.is_private, false) = false
    AND gr.created_date > (now() - interval '5 minutes')
  ORDER BY gr.created_date DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 40), 100));
$$;

REVOKE ALL ON FUNCTION public.list_public_waiting_game_rooms(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_waiting_game_rooms(int) TO anon, authenticated;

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
  v_player_ids text[];
  v_n integer;
  v_pid text;
  v_loser_count integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_room FROM public.game_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game room not found';
  END IF;

  IF NOT public.user_is_game_room_participant(p_room_id) THEN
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

  v_p1 := NULLIF(v_room.player1_id, '')::uuid;
  v_p2 := NULLIF(v_room.player2_id, '')::uuid;
  v_player_ids := public.game_room_state_player_ids(v_room.game_state);
  v_n := COALESCE(array_length(v_player_ids, 1), 0);

  v_winner := NULLIF(v_room.winner_id, '')::uuid;
  v_opp := CASE
    WHEN v_n > 2 THEN NULL
    ELSE CASE WHEN v_user = v_p1 THEN v_p2 ELSE v_p1 END
  END;
  v_loser := CASE
    WHEN v_n > 2 THEN NULL
    ELSE CASE WHEN v_winner IS NULL THEN NULL WHEN v_winner = v_p1 THEN v_p2 ELSE v_p1 END
  END;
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
    WHEN 'duren'      THEN 'Dureń'
    WHEN 'makao'      THEN 'Makao'
    WHEN 'kierki'     THEN 'Kierki'
    WHEN 'game358'    THEN '3-5-8'
    WHEN 'piki'       THEN 'Piki'
    WHEN 'kanasta'    THEN 'Kanasta'
    WHEN 'remik_gin'  THEN 'Remik gin'
    WHEN 'skat'       THEN 'Skat'
    WHEN 'bridge'     THEN 'Brydż'
    WHEN 'kierki_anulowane' THEN 'Kierki anulowane'
    WHEN 'pan'        THEN 'Pan'
    WHEN 'baska'      THEN 'Baśka'
    WHEN 'kosci'      THEN 'Kości'
    WHEN 'tryktrak'   THEN 'Tryktrak'
    WHEN 'planowanie' THEN 'Planowanie'
    WHEN 'kalambury'  THEN 'Kalambury'
    WHEN 'kulki'      THEN 'Kulki'
    WHEN 'mahjong'    THEN 'Mahjong'
    WHEN 'monopoly'   THEN 'Monopol'
    WHEN 'pilka'      THEN 'Piłka'
    WHEN 'slownoku'  THEN 'Słówoku'
    WHEN 'mlynek'    THEN 'Młynek'
    WHEN 'go'        THEN 'Go'
    WHEN 'sznap66'   THEN '66 / Sznap'
    WHEN 'bino'      THEN 'Bino'
    WHEN 'hex'       THEN 'Hex'
    WHEN 'mankala'   THEN 'Mankala'
    WHEN 'szogi'     THEN 'Szogi'
    WHEN 'xiangqi'   THEN 'Xiangqi'
    WHEN 'wyscigi'   THEN 'Wyścigi'
    WHEN 'pasjans_wyscigowy' THEN 'Wyścigowy pasjans'
    ELSE COALESCE(v_room.game_type, 'Gry online')
  END;

  IF v_bet > 0 AND v_winner IS NOT NULL AND v_n > 2 THEN
    v_loser_count := 0;
    FOREACH v_pid IN ARRAY v_player_ids LOOP
      IF v_pid IS NULL OR btrim(v_pid) = '' THEN CONTINUE; END IF;
      IF v_pid::uuid = v_winner THEN CONTINUE; END IF;
      v_loser_count := v_loser_count + 1;
      PERFORM set_config('app.bypass_guard', 'on', true);
      UPDATE public.user_profiles
      SET points_balance = GREATEST(0, COALESCE(points_balance, 0) - v_bet),
          updated_date = now()
      WHERE id = v_pid::uuid;
      INSERT INTO public.points_history (user_id, amount, type, description, reference_id)
      VALUES (v_pid::uuid, -v_bet, 'game_loss', 'Przegrana w grze: ' || v_game_name, p_room_id::text);
      PERFORM set_config('app.bypass_guard', 'off', true);
    END LOOP;
    IF v_loser_count > 0 THEN
      PERFORM set_config('app.bypass_guard', 'on', true);
      PERFORM public.award_points_for_user(
        v_winner,
        v_bet * v_loser_count,
        'game_win',
        'Wygrana w grze: ' || v_game_name,
        p_room_id::text
      );
      PERFORM set_config('app.bypass_guard', 'off', true);
    END IF;
    v_points_delta := CASE WHEN v_winner = v_user THEN v_bet * v_loser_count ELSE -v_bet END;
  ELSIF v_winner IS NOT NULL AND v_loser IS NOT NULL THEN
    v_points_delta := CASE WHEN v_winner = v_user THEN v_bet ELSE -v_bet END;
    IF v_bet > 0 THEN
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
  END IF;

  IF v_n >= 2 THEN
    UPDATE public.user_profiles
    SET games_played = COALESCE(games_played, 0) + 1, updated_date = now()
    WHERE id::text = ANY(v_player_ids);
  ELSE
    UPDATE public.user_profiles
    SET games_played = COALESCE(games_played, 0) + 1, updated_date = now()
    WHERE id IN (v_p1, v_p2);
  END IF;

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