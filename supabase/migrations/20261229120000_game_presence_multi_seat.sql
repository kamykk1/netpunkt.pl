-- Liczniki „graczy online” w katalogu: uwzględnia miejsca z game_state.players (3–4 os.), nie tylko player1/2.

CREATE OR REPLACE FUNCTION public.game_presence_online_player_ids(p_game_state text, p_player1 text, p_player2 text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN cardinality(public.game_room_state_player_ids(p_game_state)) > 0
      THEN public.game_room_state_player_ids(p_game_state)
    ELSE ARRAY_REMOVE(ARRAY[p_player1, p_player2], NULL)
  END;
$$;

REVOKE ALL ON FUNCTION public.game_presence_online_player_ids(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.game_presence_online_player_ids(text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.game_presence_by_type()
RETURNS TABLE (game_type text, players_online bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT sub.game_type, COUNT(*)::bigint
  FROM (
    SELECT gr.game_type, uid
    FROM public.game_rooms gr
    CROSS JOIN LATERAL unnest(
      public.game_presence_online_player_ids(gr.game_state, gr.player1_id, gr.player2_id)
    ) AS uid
    WHERE gr.status = 'active'
      AND uid IS NOT NULL
      AND btrim(uid) <> ''

    UNION ALL

    SELECT gr.game_type, uid
    FROM public.game_rooms gr
    CROSS JOIN LATERAL unnest(
      public.game_presence_online_player_ids(gr.game_state, gr.player1_id, gr.player2_id)
    ) AS uid
    WHERE gr.status = 'waiting'
      AND gr.created_date > now() - make_interval(mins => public.game_waiting_room_ttl_minutes())
      AND uid IS NOT NULL
      AND btrim(uid) <> ''
  ) sub
  GROUP BY sub.game_type;
$$;

REVOKE ALL ON FUNCTION public.game_presence_by_type() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.game_presence_by_type() TO authenticated;