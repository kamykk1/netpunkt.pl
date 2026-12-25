/*
  Multiplayer join na VPS: edge game-action aktualizuje game_rooms przez PostgREST (service_role).
  Trigger game_rooms_reject_client_update musi rozpoznać service_role także z request.jwt.claims.
  Dla kółka i krzyżyka join przez RPC SECURITY DEFINER z flagą server_update ( pewny bypass ).
*/

CREATE OR REPLACE FUNCTION public.game_rooms_reject_client_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  jwt_role text;
  claims jsonb;
BEGIN
  IF COALESCE(current_setting('netpunkt.game_room_server_update', true), '') = '1' THEN
    RETURN NEW;
  END IF;

  jwt_role := COALESCE(current_setting('request.jwt.claim.role', true), '');
  IF jwt_role = 'service_role' THEN
    RETURN NEW;
  END IF;

  BEGIN
    claims := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
    IF claims IS NOT NULL AND claims->>'role' = 'service_role' THEN
      RETURN NEW;
    END IF;
  EXCEPTION
    WHEN OTHERS THEN
      NULL;
  END;

  RAISE EXCEPTION 'Aktualizacja pokoju gry dozwolona wyłącznie po stronie serwera.';
END;
$function$;

CREATE OR REPLACE FUNCTION public.join_game_room_tictactoe(p_room_id uuid, p_guest_id uuid)
RETURNS public.game_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_room public.game_rooms%ROWTYPE;
  v_profile public.user_profiles%ROWTYPE;
  v_name text;
  v_email text;
BEGIN
  IF p_guest_id IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, aby grać.';
  END IF;

  PERFORM set_config('netpunkt.game_room_server_update', '1', true);

  SELECT * INTO v_room FROM public.game_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono pokoju.';
  END IF;
  IF v_room.game_type IS DISTINCT FROM 'tictactoe' THEN
    RAISE EXCEPTION 'Ta gra nie jest obsługiwana.';
  END IF;
  IF v_room.status <> 'waiting' OR v_room.player2_id IS NOT NULL THEN
    RAISE EXCEPTION 'Pokój jest już pełny.';
  END IF;
  IF v_room.player1_id = p_guest_id::text THEN
    RAISE EXCEPTION 'Nie możesz dołączyć do własnego pokoju.';
  END IF;

  SELECT * INTO v_profile FROM public.user_profiles WHERE id = p_guest_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brak profilu gracza.';
  END IF;
  IF COALESCE(v_room.bet_points, 0) > COALESCE(v_profile.points_balance, 0) THEN
    RAISE EXCEPTION 'Niewystarczające punkty';
  END IF;

  SELECT u.email INTO v_email FROM auth.users u WHERE u.id = p_guest_id;
  v_name := COALESCE(v_profile.game_nick, v_profile.display_name, v_email, 'Gracz 2');

  UPDATE public.game_rooms gr
  SET
    player2_id = p_guest_id::text,
    player2_email = v_email,
    player2_name = v_name,
    player2_login = v_profile.login,
    player2_elo = COALESCE(v_profile.elo_rating, 1000),
    status = 'active',
    game_state = '{"board":[null,null,null,null,null,null,null,null,null]}'::text,
    current_turn = gr.player1_id,
    turn_started_at = NULL,
    state_version = COALESCE(gr.state_version, 0) + 1,
    updated_date = now()
  WHERE gr.id = p_room_id
    AND gr.state_version = v_room.state_version
  RETURNING * INTO v_room;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Stan gry zmienił się równocześnie. Odśwież pokój i spróbuj ponownie.';
  END IF;

  RETURN v_room;
END;
$function$;

REVOKE ALL ON FUNCTION public.join_game_room_tictactoe(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_game_room_tictactoe(uuid, uuid) TO service_role;