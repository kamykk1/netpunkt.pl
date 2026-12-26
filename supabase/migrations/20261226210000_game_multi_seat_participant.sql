-- Gry 3–4 osobowe: uczestnik w game_state.players ma dostęp (RLS + RPC sync).

CREATE OR REPLACE FUNCTION public.game_room_state_player_ids(p_game_state text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    ARRAY(
      SELECT elem->>'id'
      FROM jsonb_array_elements(
        CASE
          WHEN p_game_state IS NULL OR btrim(p_game_state) = '' THEN '[]'::jsonb
          ELSE COALESCE(NULLIF(p_game_state, '')::jsonb->'players', '[]'::jsonb)
        END
      ) AS elem
      WHERE elem ? 'id' AND NULLIF(trim(elem->>'id'), '') IS NOT NULL
    ),
    ARRAY[]::text[]
  );
$$;

REVOKE ALL ON FUNCTION public.game_room_state_player_ids(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.game_room_state_player_ids(text) TO authenticated;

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
        OR auth.uid()::text = ANY(public.game_room_state_player_ids(gr.game_state))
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
        OR auth.uid()::text = ANY(public.game_room_state_player_ids(gr.game_state))
      )
  );
$$;

DROP POLICY IF EXISTS rooms_select_participants ON public.game_rooms;

CREATE POLICY rooms_select_participants ON public.game_rooms
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR auth.uid() = created_by
    OR public.user_is_game_room_participant(id)
    OR status = 'finished'
  );

DROP FUNCTION IF EXISTS public.get_game_room_if_participant(uuid);

CREATE FUNCTION public.get_game_room_if_participant(p_room_id uuid)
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
  game_state text,
  state_version integer,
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
    gr.game_state,
    COALESCE(gr.state_version, 0)::integer,
    gr.created_by,
    gr.created_date,
    gr.updated_date
  FROM public.game_rooms gr
  WHERE gr.id = p_room_id
    AND public.user_is_game_room_participant(p_room_id)
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_game_room_if_participant(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_game_room_if_participant(uuid) TO authenticated;

COMMENT ON FUNCTION public.user_is_game_room_participant(uuid) IS
  'Uczestnik pokoju: kolumny player1/2, created_by lub id w game_state.players (gry 3–4 os.).';

COMMENT ON FUNCTION public.get_game_room_if_participant(uuid) IS
  'Pokój z game_state dla uczestnika — sync hosta bez PostgREST SELECT na revoked kolumnach.';