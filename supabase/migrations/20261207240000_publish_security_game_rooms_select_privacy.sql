/*
  Publish security: nie wyciągaj cudzych e-maili z game_rooms przez PostgREST.
  - SELECT: uczestnik, twórca, admin lub pokoje „waiting” (lobby).
  - Kolumny player*_email niewidoczne dla authenticated (tylko service_role / backend).
*/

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
    OR status = 'waiting'
  );

REVOKE SELECT (player1_email, player2_email) ON public.game_rooms FROM authenticated;