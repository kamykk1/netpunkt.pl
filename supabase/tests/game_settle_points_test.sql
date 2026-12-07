/*
  Test rozliczenia stawki: przegrany -bet, zwycięzca +bet (settle_game_room).
  Uruchom na dev stacku po utworzeniu dwóch profili testowych.

  Oczekiwany wynik: suma zmian salda = 0, wpisy game_win / game_loss.
*/
DO $$
DECLARE
  v_p1 uuid := gen_random_uuid();
  v_p2 uuid := gen_random_uuid();
  v_room uuid := gen_random_uuid();
  v_bet int := 25;
  v_bal1 numeric;
  v_bal2 numeric;
BEGIN
  INSERT INTO public.user_profiles (id, display_name, login, referral_code, points_balance, created_date, updated_date)
  VALUES
    (v_p1, 'Test Win', 'testwin' || substr(v_p1::text, 1, 4), 'TW' || substr(v_p1::text, 1, 4), 500, now(), now()),
    (v_p2, 'Test Lose', 'testlose' || substr(v_p2::text, 1, 4), 'TL' || substr(v_p2::text, 1, 4), 500, now(), now());

  INSERT INTO public.game_rooms (
    id, game_type, game_mode, status, bet_points, player1_id, player2_id, winner_id, settled_at, created_date, updated_date, state_version
  ) VALUES (
    v_room, 'domino', 'classic', 'finished', v_bet, v_p1, v_p2, v_p1, NULL, now(), now(), 1
  );

  PERFORM set_config('request.jwt.claim.sub', v_p1::text, true);
  PERFORM public.settle_game_room(v_room);

  SELECT points_balance INTO v_bal1 FROM public.user_profiles WHERE id = v_p1;
  SELECT points_balance INTO v_bal2 FROM public.user_profiles WHERE id = v_p2;

  IF v_bal1 <> 525 OR v_bal2 <> 475 THEN
    RAISE EXCEPTION 'Błędne saldo po rozliczeniu: p1=%, p2=% (oczekiwano 525/475)', v_bal1, v_bal2;
  END IF;

  RAISE NOTICE 'OK: rozliczenie stawki % pkt — zwycięzca +%, przegrany -%', v_bet, v_bet, v_bet;

  DELETE FROM public.points_history WHERE reference_id = v_room::text;
  DELETE FROM public.game_rooms WHERE id = v_room;
  DELETE FROM public.user_profiles WHERE id IN (v_p1, v_p2);
END $$;