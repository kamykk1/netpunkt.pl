/*
  Publish security: czat i lobby gier.
  - game_chats: SELECT tylko dla uczestników pokoju.
  - game_rooms: SELECT na tabeli — uczestnik, admin lub historia finished (ranking);
    publiczne lobby waiting — wyłącznie przez RPC bez game_state.
*/

CREATE OR REPLACE FUNCTION public.user_is_game_room_participant(p_room_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.game_rooms gr
    WHERE gr.id = p_room_id
      AND (
        public.is_admin()
        OR auth.uid() = gr.created_by
        OR auth.uid()::text = gr.player1_id
        OR auth.uid()::text = gr.player2_id
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.user_is_game_room_participant_text(p_room_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.game_rooms gr
    WHERE gr.id::text = trim(p_room_id)
      AND (
        public.is_admin()
        OR auth.uid() = gr.created_by
        OR auth.uid()::text = gr.player1_id
        OR auth.uid()::text = gr.player2_id
      )
  );
$$;

REVOKE ALL ON FUNCTION public.user_is_game_room_participant(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.user_is_game_room_participant_text(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_is_game_room_participant(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_is_game_room_participant_text(text) TO authenticated;

-- ── game_chats ──
DROP POLICY IF EXISTS "chats_select" ON public.game_chats;

CREATE POLICY chats_select ON public.game_chats
  FOR SELECT TO authenticated
  USING (public.user_is_game_room_participant_text(game_room_id));

DROP POLICY IF EXISTS "chats_insert" ON public.game_chats;

CREATE POLICY chats_insert ON public.game_chats
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND public.user_is_game_room_participant_text(game_room_id)
  );

-- ── game_rooms SELECT (bez publicznego harvestingu waiting + game_state) ──
DROP POLICY IF EXISTS rooms_select ON public.game_rooms;
DROP POLICY IF EXISTS "rooms_select" ON public.game_rooms;
DROP POLICY IF EXISTS rooms_select_participants ON public.game_rooms;

CREATE POLICY rooms_select_participants ON public.game_rooms
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR auth.uid() = created_by
    OR auth.uid()::text = player1_id
    OR auth.uid()::text = player2_id
    OR status = 'finished'
  );

REVOKE SELECT (game_state, player1_email, player2_email) ON public.game_rooms FROM authenticated;

CREATE OR REPLACE FUNCTION public.list_public_waiting_game_rooms(p_limit int DEFAULT 40)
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
    gr.player1_login,
    gr.player2_login,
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
    gr.created_by,
    gr.created_date,
    gr.updated_date
  FROM public.game_rooms gr
  WHERE gr.status = 'waiting'
    AND COALESCE(gr.is_private, false) = false
    AND gr.created_date > (now() - interval '72 hours')
  ORDER BY gr.created_date DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 40), 100));
$$;

CREATE OR REPLACE FUNCTION public.get_game_room_for_join(p_room_id uuid)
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
    gr.player1_login,
    gr.player2_login,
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
    gr.created_by,
    gr.created_date,
    gr.updated_date
  FROM public.game_rooms gr
  WHERE gr.id = p_room_id
    AND gr.status = 'waiting'
    AND gr.created_date > (now() - interval '72 hours')
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.game_presence_by_type()
RETURNS TABLE (game_type text, players_online bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT sub.game_type, COUNT(*)::bigint
  FROM (
    SELECT gr.game_type, gr.player1_id AS uid
    FROM public.game_rooms gr
    WHERE gr.status IN ('waiting', 'active')
      AND gr.player1_id IS NOT NULL
      AND btrim(gr.player1_id) <> ''
    UNION ALL
    SELECT gr.game_type, gr.player2_id
    FROM public.game_rooms gr
    WHERE gr.status IN ('waiting', 'active')
      AND gr.player2_id IS NOT NULL
      AND btrim(gr.player2_id) <> ''
  ) sub
  GROUP BY sub.game_type;
$$;

REVOKE ALL ON FUNCTION public.list_public_waiting_game_rooms(int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_game_room_for_join(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.game_presence_by_type() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_public_waiting_game_rooms(int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_game_room_for_join(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.game_presence_by_type() TO authenticated;