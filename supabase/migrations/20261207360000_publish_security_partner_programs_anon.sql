/*
  Publish: anon nie czyta partner_programs (api_secret). Tylko widok katalogu.
*/
REVOKE ALL ON TABLE public.partner_programs FROM anon;
REVOKE SELECT ON TABLE public.partner_programs FROM anon;

DROP POLICY IF EXISTS "programs_read_public" ON public.partner_programs;
DROP POLICY IF EXISTS programs_read_public ON public.partner_programs;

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

DROP POLICY IF EXISTS "pp_select" ON public.partner_programs;
CREATE POLICY "pp_select" ON public.partner_programs
  FOR SELECT TO authenticated
  USING (public.is_admin());