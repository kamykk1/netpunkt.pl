/*
# Fix draw_contest_winner: remove reference_type from notifications insert
*/
CREATE OR REPLACE FUNCTION public.draw_contest_winner(
  p_contest_id UUID
)
RETURNS TABLE (user_id UUID, display_name TEXT, prize_text TEXT, prize_value_pln NUMERIC)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_contest public.contests%ROWTYPE;
  v_remaining INTEGER;
  v_winner_id UUID;
  v_winner_name TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Tylko administrator może losować zwycięzców.';
  END IF;

  SELECT * INTO v_contest FROM public.contests WHERE id = p_contest_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Konkurs nie istnieje.';
  END IF;

  SELECT GREATEST(v_contest.max_winners - COUNT(*), 0) INTO v_remaining
    FROM public.contest_winners WHERE contest_id = p_contest_id;

  IF v_remaining = 0 THEN
    RAISE EXCEPTION 'Wszyscy zwycięzcy zostali już wylosowani (max_winners=%).', v_contest.max_winners;
  END IF;

  SELECT cp.user_id INTO v_winner_id
    FROM public.contest_participants cp
    WHERE cp.contest_id = p_contest_id
      AND cp.user_id NOT IN (SELECT user_id FROM public.contest_winners WHERE contest_id = p_contest_id)
    ORDER BY random()
    LIMIT 1;

  IF v_winner_id IS NULL THEN
    RAISE EXCEPTION 'Brak uczestników do wylosowania.';
  END IF;

  SELECT display_name INTO v_winner_name FROM public.user_profiles WHERE id = v_winner_id;

  INSERT INTO public.contest_winners (contest_id, user_id, prize_text, prize_value_pln, drawn_by)
  VALUES (p_contest_id, v_winner_id, v_contest.prize_text, v_contest.prize_value_pln, auth.uid());

  INSERT INTO public.notifications (user_id, type, title, message, is_read, created_date, updated_date)
  VALUES (v_winner_id, 'achievement', 'Gratulacje! Wygrałeś w konkursie!',
          CONCAT('Wygrałeś: ', v_contest.prize_text, ' w konkursie "', v_contest.name, '".'),
          false, now(), now());

  RETURN QUERY SELECT v_winner_id, v_winner_name, v_contest.prize_text, v_contest.prize_value_pln;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.draw_contest_winner(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.draw_contest_winner(uuid) TO authenticated;
