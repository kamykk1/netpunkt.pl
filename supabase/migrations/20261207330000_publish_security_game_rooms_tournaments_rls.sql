/*
  Publish security: potwierdzenie restrykcyjnych RLS (VPS / review).
  - game_rooms: brak DELETE z przeglądarki.
  - tournaments: mutacje tylko admin.
  - tournament_participants: UPDATE/DELETE własny wpis lub admin.
*/

DROP POLICY IF EXISTS "rooms_delete" ON public.game_rooms;
REVOKE DELETE ON TABLE public.game_rooms FROM authenticated;

DROP POLICY IF EXISTS "tournaments_insert" ON public.tournaments;
DROP POLICY IF EXISTS "tournaments_update" ON public.tournaments;
DROP POLICY IF EXISTS "tournaments_delete" ON public.tournaments;
CREATE POLICY "tournaments_insert" ON public.tournaments
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "tournaments_update" ON public.tournaments
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "tournaments_delete" ON public.tournaments
  FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "tp_update" ON public.tournament_participants;
DROP POLICY IF EXISTS "tp_delete" ON public.tournament_participants;
CREATE POLICY "tp_update" ON public.tournament_participants
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "tp_delete" ON public.tournament_participants
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());