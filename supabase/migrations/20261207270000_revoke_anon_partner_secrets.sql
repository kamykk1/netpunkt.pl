/*
  Publish (publiczna aplikacja): rola anon nie może czytać partner_programs
  (w tym api_secret). Katalog bez sekretów przez widok partner_programs_catalog.
*/

REVOKE ALL ON TABLE public.partner_programs FROM anon;
REVOKE SELECT ON TABLE public.partner_programs FROM anon;

DROP VIEW IF EXISTS public.partner_programs_catalog;

CREATE VIEW public.partner_programs_catalog
WITH (security_invoker = true) AS
SELECT
  id,
  slug,
  name,
  description,
  commission_rate,
  commission_type,
  status,
  network,
  tracking_url,
  api_url,
  is_enabled,
  points_multiplier,
  default_points_per_action,
  created_date,
  updated_date
FROM public.partner_programs
WHERE COALESCE(is_enabled, true) = true;

GRANT SELECT ON public.partner_programs_catalog TO anon, authenticated;

COMMENT ON VIEW public.partner_programs_catalog IS
  'Publiczny katalog programów partnerskich bez api_key / api_secret.';

-- Lobby: tylko publiczne pokoje waiting, nie starsze niż 72h (ograniczenie harvestingu).
DROP POLICY IF EXISTS rooms_select_participants ON public.game_rooms;

CREATE POLICY rooms_select_participants ON public.game_rooms
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR auth.uid() = created_by
    OR auth.uid()::text = player1_id
    OR auth.uid()::text = player2_id
    OR (
      status = 'waiting'
      AND COALESCE(is_private, false) = false
      AND created_date > (now() - interval '72 hours')
    )
  );