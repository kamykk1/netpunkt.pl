/*
  Gość (anon) nie czyta site_settings bezpośrednio — tylko RPC z białą listą kluczy.
*/

CREATE OR REPLACE FUNCTION public.public_site_setting_key_allowed(p_key text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(p_key, '') <> ''
    AND p_key = ANY(ARRAY[
      'landing_hero_top',
      'landing_hero_main',
      'landing_hero_bottom',
      'landing_hero_badge',
      'landing_cta_title',
      'landing_cta_text',
      'landing_stat_1',
      'landing_stat_2',
      'landing_stat_3',
      'landing_stat_4',
      'landing_step_1',
      'landing_step_2',
      'landing_step_3',
      'cashback_point_rate',
      'financial_contests_banner_enabled'
    ]::text[]);
$$;

CREATE OR REPLACE FUNCTION public.get_public_site_settings(p_keys text[])
RETURNS TABLE(setting_key text, setting_value text)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT s.setting_key, s.setting_value
  FROM public.site_settings s
  WHERE s.setting_key = ANY(p_keys)
    AND public.public_site_setting_key_allowed(s.setting_key)
    AND NOT public.site_setting_is_sensitive(s.setting_key);
$$;

REVOKE ALL ON FUNCTION public.get_public_site_settings(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_site_settings(text[]) TO anon, authenticated;

DROP POLICY IF EXISTS settings_select ON public.site_settings;

CREATE POLICY settings_select ON public.site_settings
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR NOT public.site_setting_is_sensitive(setting_key)
  );