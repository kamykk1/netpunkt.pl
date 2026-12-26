-- Login w rankingach/grach, reklamy systemowe na czacie (admin), join po loginie.

-- ── Ranking publiczny: login jako nazwa ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.list_season_ranking(p_limit integer DEFAULT 100)
RETURNS TABLE (
  id uuid,
  display_name text,
  login text,
  avatar_emoji text,
  avatar_url text,
  active_frame text,
  elo_rating integer,
  current_league text,
  games_won integer,
  games_played integer,
  season_peak_elo integer
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $$
  SELECT
    up.id,
    COALESCE(
      NULLIF(trim(up.login), ''),
      NULLIF(trim(up.display_name), ''),
      'Gracz'
    ) AS display_name,
    up.login,
    up.avatar_emoji,
    up.avatar_url,
    up.active_frame,
    COALESCE(up.elo_rating, 1000)::integer AS elo_rating,
    up.current_league,
    COALESCE(up.games_won, 0)::integer AS games_won,
    COALESCE(up.games_played, 0)::integer AS games_played,
    COALESCE(up.season_peak_elo, up.elo_rating, 1000)::integer AS season_peak_elo
  FROM public.user_profiles up
  WHERE COALESCE(up.is_blocked, false) = false
    AND COALESCE(up.is_advertiser, false) = false
  ORDER BY COALESCE(up.elo_rating, 1000) DESC, up.games_won DESC NULLS LAST, up.created_date ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200);
$$;

-- ── Join tictactoe: nazwa = login ─────────────────────────────────────────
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

  IF v_room.player2_id = p_guest_id::text AND v_room.status = 'active' THEN
    RETURN v_room;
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
  v_name := COALESCE(
    NULLIF(trim(v_profile.login), ''),
    NULLIF(trim(v_profile.game_nick), ''),
    NULLIF(trim(v_profile.display_name), ''),
    NULLIF(split_part(COALESCE(v_email, ''), '@', 1), ''),
    'Gracz'
  );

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

-- ── Czat: wiadomości systemowe + znaczniki promocji na pokoju ─────────────
ALTER TABLE public.game_chats
  ADD COLUMN IF NOT EXISTS is_system boolean NOT NULL DEFAULT false;

ALTER TABLE public.game_chats
  ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.game_rooms
  ADD COLUMN IF NOT EXISTS chat_promo_start_at timestamptz,
  ADD COLUMN IF NOT EXISTS chat_promo_last_interval_at timestamptz;

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('games_chat_promo_enabled', 'false', 'boolean', 'games', 'Reklama tekstowa (link) na czacie w grach multiplayer'),
  ('games_chat_promo_text', 'Sprawdź ofertę partnerów netPunkt:', 'text', 'games', 'Tekst reklamy na czacie (bez linku)'),
  ('games_chat_promo_url', '', 'text', 'games', 'URL reklamy — wyświetlany jako tekst na czacie'),
  ('games_chat_promo_interval_min', '15', 'number', 'games', 'Co ile minut powtórzyć reklamę w trakcie gry'),
  ('games_chat_promo_on_start', 'true', 'boolean', 'games', 'Wyślij reklamę na początku aktywnej gry')
ON CONFLICT (setting_key) DO NOTHING;