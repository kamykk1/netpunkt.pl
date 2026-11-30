-- 1) Achievement rewards: server-side unlock + one-time point payout.
ALTER TABLE public.user_achievements
  ADD COLUMN IF NOT EXISTS reward_claimed boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.sync_game_achievements()
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_played integer;
  v_won integer;
  v_total numeric := 0;
  rec record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT COALESCE(games_played, 0), COALESCE(games_won, 0)
  INTO v_played, v_won
  FROM public.user_profiles WHERE id = v_user;

  FOR rec IN
    SELECT * FROM (VALUES
      ('first_game', 'Pierwszy krok',      10,  v_played >= 1),
      ('first_win',  'Pierwsza wygrana',   20,  v_won >= 1),
      ('wins_5',     'Pięć wygranych',     30,  v_won >= 5),
      ('wins_25',    'Weteran',            75,  v_won >= 25),
      ('wins_100',   'Legenda',            200, v_won >= 100),
      ('played_10',  'Aktywny gracz',      25,  v_played >= 10),
      ('played_50',  'Zapalony gracz',     100, v_played >= 50),
      ('multi_win_5','Challenger',         50,  v_won >= 5 AND v_played >= 5)
    ) AS t(key, label, pts, unlocked)
  LOOP
    CONTINUE WHEN NOT rec.unlocked;
    IF NOT EXISTS (
      SELECT 1 FROM public.user_achievements
      WHERE user_id = v_user AND achievement_key = rec.key
    ) THEN
      INSERT INTO public.user_achievements (user_id, achievement_key, unlocked_at, reward_claimed)
      VALUES (v_user, rec.key, now(), true);
      PERFORM public.award_points_for_user(v_user, rec.pts, 'achievement', 'Osiągnięcie w grach: ' || rec.label, rec.key);
      v_total := v_total + rec.pts;
    END IF;
  END LOOP;

  RETURN v_total;
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.sync_game_achievements() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_game_achievements() TO authenticated;

-- 2) Game name inside the points-history descriptions.
CREATE OR REPLACE FUNCTION public.settle_game_room(p_room_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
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
    RETURN jsonb_build_object('already_settled', true, 'elo_change', 0);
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
    ELSE COALESCE(v_room.game_type, 'Gry online')
  END;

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
    'elo_change', CASE WHEN v_ranked AND v_opp IS NOT NULL THEN (v_my_new - v_my_elo) ELSE 0 END
  );
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.settle_game_room(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.settle_game_room(uuid) TO authenticated;

-- 3) Fix descriptions of already-recorded entries.
UPDATE public.points_history h
SET description = CASE h.type WHEN 'game_win' THEN 'Wygrana w grze: ' || g.n ELSE 'Przegrana w grze: ' || g.n END
FROM (
  SELECT id, CASE game_type
    WHEN 'battleship' THEN 'Okręty'
    WHEN 'tictactoe'  THEN 'Kółko i Krzyżyk'
    WHEN 'connect4'   THEN 'Cztery w rzędzie'
    WHEN 'chess'      THEN 'Szachy'
    WHEN 'checkers'   THEN 'Warcaby'
    WHEN 'ludo'       THEN 'Chińczyk'
    ELSE COALESCE(game_type, 'Gry online')
  END AS n
  FROM public.game_rooms
) g
WHERE h.reference_id = g.id::text
  AND h.type IN ('game_win', 'game_loss')
  AND h.description IN ('Wygrana w grze', 'Przegrana stawka w grze');