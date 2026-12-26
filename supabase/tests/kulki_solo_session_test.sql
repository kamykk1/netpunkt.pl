/*
  Test Kulki solo: sesja + strzał do wygranej (wymaga …26230000).
  Uruchom na dev stacku po zalogowanym kontekście JWT w skrypcie instalatora.
*/
DO $$
DECLARE
  v_user uuid := gen_random_uuid();
  v_session uuid;
  v_res jsonb;
  v_score int := 0;
  v_i int;
  v_bal numeric;
BEGIN
  INSERT INTO public.user_profiles (id, display_name, login, referral_code, points_balance, created_date, updated_date)
  VALUES (v_user, 'Kulki Solo', 'kulkitest' || substr(v_user::text, 1, 4), 'KS' || substr(v_user::text, 1, 4), 500, now(), now());

  PERFORM set_config('request.jwt.claim.sub', v_user::text, true);

  v_session := public.start_kulki_solo_session();
  IF v_session IS NULL THEN
    RAISE EXCEPTION 'Brak session_id';
  END IF;

  FOR v_i IN 1..120 LOOP
    v_res := public.kulki_solo_shot(v_session, 10, 4);
    v_score := COALESCE((v_res->>'score')::int, v_score);
  EXIT WHEN COALESCE((v_res->>'finished')::boolean, false);
  END LOOP;

  IF NOT COALESCE((v_res->>'finished')::boolean, false) THEN
    RAISE EXCEPTION 'Nie osiągnięto celu 50 pkt w 120 strzałach (wynik=%)', v_score;
  END IF;

  SELECT points_balance INTO v_bal FROM public.user_profiles WHERE id = v_user;
  IF v_bal <= 500 THEN
    RAISE EXCEPTION 'Brak nagrody netPunktów po wygranej (saldo=%)', v_bal;
  END IF;

  RAISE NOTICE 'OK: Kulki solo wygrana, wynik=%, saldo=%', v_score, v_bal;

  DELETE FROM public.points_history WHERE user_id = v_user;
  DELETE FROM public.game_scores WHERE user_id = v_user;
  DELETE FROM public.solo_game_sessions WHERE user_id = v_user;
  DELETE FROM public.user_profiles WHERE id = v_user;
END $$;