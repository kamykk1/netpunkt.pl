-- Host (i uczestnik) odświeża pokój bez polegania na PostgREST filter + kolumny z revoke.
CREATE OR REPLACE FUNCTION public.get_game_room_if_participant(p_room_id uuid)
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
    AND (
      auth.uid() = gr.created_by
      OR auth.uid()::text = gr.player1_id
      OR auth.uid()::text = gr.player2_id
      OR public.is_admin()
    )
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_game_room_if_participant(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_game_room_if_participant(uuid) TO authenticated;