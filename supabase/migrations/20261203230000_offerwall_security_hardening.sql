/*
  # Offerwall — sekrety sieci i punkty tylko z zaufanego postbacku

  - Widok publiczny bez api_key / api_secret / postback_secret
  - Ukończenia offerwall: INSERT wyłącznie po stronie serwera (postback)
  - award_offerwall_points: tylko service_role + walidacja źródła postbacku
*/

ALTER TABLE public.offerwall_completions
  ADD COLUMN IF NOT EXISTS postback_verified boolean NOT NULL DEFAULT false;

CREATE OR REPLACE VIEW public.offerwall_networks_public
WITH (security_invoker = true) AS
SELECT
  id,
  name,
  slug,
  publisher_id,
  points_multiplier,
  is_active,
  widget_url,
  description,
  created_date,
  updated_date
FROM public.offerwall_networks
WHERE is_active = true;

GRANT SELECT ON public.offerwall_networks_public TO authenticated, anon;

DROP POLICY IF EXISTS "own_select" ON public.offerwall_networks;
CREATE POLICY "offerwall_networks_select_admin"
  ON public.offerwall_networks
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "oc_insert" ON public.offerwall_completions;
CREATE POLICY "offerwall_completions_no_client_insert"
  ON public.offerwall_completions
  FOR INSERT
  TO authenticated
  WITH CHECK (false);

REVOKE INSERT ON public.offerwall_completions FROM anon, authenticated;
GRANT INSERT ON public.offerwall_completions TO service_role;

CREATE OR REPLACE FUNCTION public.award_offerwall_points(p_completion_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  comp record;
  v_points integer;
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Offerwall points can only be awarded server-side.';
  END IF;

  SELECT * INTO comp FROM public.offerwall_completions WHERE id = p_completion_id;
  IF NOT FOUND THEN RETURN 0; END IF;
  IF comp.status = 'awarded' THEN RETURN comp.points_reward; END IF;
  IF COALESCE(comp.postback_verified, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Completion was not verified by postback.';
  END IF;
  IF comp.status NOT IN ('completed', 'approved') THEN
    RETURN 0;
  END IF;

  v_points := comp.points_reward;
  IF v_points <= 0 OR v_points > 50000 THEN RETURN 0; END IF;

  PERFORM public.award_points_for_user(
    comp.user_id,
    v_points,
    'offerwall',
    CONCAT('Offerwall: ', COALESCE(comp.title, comp.network_slug, 'oferta')),
    p_completion_id::text
  );

  UPDATE public.offerwall_completions
    SET status = 'awarded', updated_date = now()
  WHERE id = p_completion_id;

  RETURN v_points;
END;
$function$;

REVOKE ALL ON FUNCTION public.award_offerwall_points(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_offerwall_points(uuid) TO service_role;