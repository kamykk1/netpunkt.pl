/*
  Uczestnictwo w konkursie tylko przez auto_enroll (SECURITY DEFINER) lub admina.
  Zwykły użytkownik nie może sam wstawić wiersza do contest_participants.
*/

DROP POLICY IF EXISTS "cp_insert" ON public.contest_participants;
CREATE POLICY "cp_insert" ON public.contest_participants
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());