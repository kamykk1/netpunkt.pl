/*
  Offerwall: wiele programów (provider) + tryb wyświetlania + konfiguracja integracji.
*/

ALTER TABLE public.offerwall_networks
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'custom',
  ADD COLUMN IF NOT EXISTS display_mode text NOT NULL DEFAULT 'new_tab',
  ADD COLUMN IF NOT EXISTS integration_config jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.offerwall_networks.provider IS
  'cpx_research | offertoro | ayet_studios | lootably | bitlabs | theoremreach | custom | catalog_only';
COMMENT ON COLUMN public.offerwall_networks.display_mode IS 'new_tab | iframe | catalog_only';
COMMENT ON COLUMN public.offerwall_networks.integration_config IS
  'Publiczne ustawienia integracji (np. dodatkowe query), bez sekretów API.';

DROP VIEW IF EXISTS public.offerwall_networks_public;

CREATE VIEW public.offerwall_networks_public
WITH (security_invoker = true) AS
SELECT
  id,
  name,
  slug,
  provider,
  display_mode,
  publisher_id,
  points_multiplier,
  is_active,
  widget_url,
  description,
  integration_config,
  created_date,
  updated_date
FROM public.offerwall_networks
WHERE is_active = true;

GRANT SELECT ON public.offerwall_networks_public TO authenticated, anon;

CREATE OR REPLACE FUNCTION public.build_offerwall_entry_url(p_network_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_net public.offerwall_networks%ROWTYPE;
  v_profile public.user_profiles%ROWTYPE;
  v_tpl text;
  v_out text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  SELECT * INTO v_net FROM public.offerwall_networks WHERE id = p_network_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Network not found.';
  END IF;

  IF v_net.display_mode = 'catalog_only' OR v_net.provider = 'catalog_only' THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_profile FROM public.user_profiles WHERE id = v_uid;

  v_tpl := NULLIF(btrim(v_net.widget_url), '');
  IF v_tpl IS NULL THEN
  CASE v_net.provider
      WHEN 'cpx_research' THEN
        v_tpl := 'https://offers.cpx-research.com/index.php?app_id={publisher_id}&ext_user_id={user_id}';
      WHEN 'offertoro' THEN
        v_tpl := 'https://www.offertoro.com/ifr/show/{publisher_id}/{user_id}';
      WHEN 'ayet_studios' THEN
        v_tpl := 'https://offerwall.ayet.io/offers?adSlot={publisher_id}&externalIdentifier={user_id}';
      WHEN 'lootably' THEN
        v_tpl := 'https://wall.lootably.com/?placementID={publisher_id}&sid={user_id}';
      WHEN 'bitlabs' THEN
        v_tpl := 'https://web.bitlabs.ai/?token={publisher_id}&uid={user_id}';
      WHEN 'theoremreach' THEN
        v_tpl := 'https://theoremreach.com/respondents_entry/direct?api_key={publisher_id}&user_id={user_id}';
      ELSE
        RAISE EXCEPTION 'Brak skonfigurowanego adresu programu.';
    END CASE;
  END IF;

  v_out := v_tpl;
  v_out := replace(v_out, '{publisher_id}', COALESCE(v_net.publisher_id, ''));
  v_out := replace(v_out, '{user_id}', v_uid::text);
  v_out := replace(v_out, '{referral_code}', COALESCE(v_profile.referral_code, v_uid::text));
  v_out := replace(v_out, '{email}', COALESCE((SELECT email FROM auth.users WHERE id = v_uid), ''));

  RETURN v_out;
END;
$function$;

REVOKE ALL ON FUNCTION public.build_offerwall_entry_url(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.build_offerwall_entry_url(uuid) TO authenticated;