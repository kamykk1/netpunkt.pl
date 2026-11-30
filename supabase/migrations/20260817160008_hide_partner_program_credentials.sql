/*
  # F12 — partner program credentials are no longer readable by members

  `partner_programs` was readable in full by every signed-in member, including
  `api_key` and `api_secret`. The secret is what authenticates the cashback
  postback endpoint, so publishing it let any member forge reward callbacks.

  Column-level SELECT now excludes the two credential columns for the
  authenticated role. Admins read them through `admin_get_partner_credentials`,
  which checks `is_admin()` server-side, so the admin editor keeps working.
*/

REVOKE SELECT ON public.partner_programs FROM authenticated;

GRANT SELECT (
  id, name, description, commission_rate, commission_type, status, network,
  tracking_url, created_by, created_date, updated_date, slug, api_url,
  is_enabled, points_multiplier, default_points_per_action
) ON public.partner_programs TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_get_partner_credentials(p_program_id uuid)
RETURNS TABLE (api_key text, api_secret text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;
  RETURN QUERY
    SELECT pp.api_key, pp.api_secret
      FROM public.partner_programs pp
     WHERE pp.id = p_program_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_get_partner_credentials(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_partner_credentials(uuid) TO authenticated;
