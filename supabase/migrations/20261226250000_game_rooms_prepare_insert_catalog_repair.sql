/*
  Naprawa: na części VPS funkcja game_rooms_prepare_insert() zatrzymała się na starszej
  whitelistcie (bez mahjong i reszty katalogu z 20261207130000). Ta migracja jest
  idempotentna — CREATE OR REPLACE — i uruchomi się przy kolejnym update-vps.
*/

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
    'literaki', 'domino', 'tysiac', 'gomoku', 'reversi',
    'kulki', 'mahjong', 'monopoly', 'pilka', 'kalambury', 'kosci', 'tryktrak', 'game358',
    'makao', 'baska', 'pan', 'bridge', 'piki', 'duren', 'planowanie', 'kanasta', 'remik_gin',
    'kierki', 'skat', 'kierki_anulowane',
    'slownoku', 'mlynek', 'go', 'bino', 'hex', 'mankala', 'szogi', 'xiangqi', 'wyscigi',
    'pasjans_wyscigowy', 'sznap66'
  ) THEN
    RAISE EXCEPTION 'Unknown game type: %', NEW.game_type;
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
    WHEN NEW.game_type IN ('tysiac', 'skat') THEN 3
    WHEN NEW.game_type IN ('bridge', 'piki', 'kierki', 'kierki_anulowane', 'game358', 'makao', 'kanasta', 'mahjong', 'pan', 'pasjans_wyscigowy') THEN LEAST(GREATEST(COALESCE(NEW.max_players, 2), 2), 4)
    WHEN NEW.game_type IN ('kalambury', 'baska', 'kosci', 'planowanie', 'pilka', 'monopoly', 'bino') THEN LEAST(GREATEST(COALESCE(NEW.max_players, 2), 2), 8)
    WHEN NEW.game_type IN ('kulki', 'wyscigi') THEN LEAST(GREATEST(COALESCE(NEW.max_players, 2), 2), 4)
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