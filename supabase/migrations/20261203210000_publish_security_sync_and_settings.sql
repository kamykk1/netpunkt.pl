/*
  # Publikacja — sync i wrażliwe ustawienia

  1. Centralna funkcja określająca wrażliwe klucze site_settings (RLS SELECT).
  2. Uaktualniona polityka settings_select — sekrety tylko dla moderatorów (is_admin()).
*/

CREATE OR REPLACE FUNCTION public.site_setting_is_sensitive(p_key text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(p_key, '') <> ''
    AND (
      p_key ILIKE '%api_key%'
      OR p_key ILIKE '%api_token%'
      OR p_key ILIKE '%secret%'
      OR p_key ILIKE '%password%'
      OR p_key ILIKE '%private_key%'
      OR p_key ILIKE '%client_id%'
      OR p_key ILIKE '%client_secret%'
      OR (
        p_key ILIKE '%token%'
        AND p_key NOT IN ('cashback_sync_priority')
      )
      OR p_key ILIKE 'admitad_%'
      OR p_key ILIKE 'awin_%'
      OR p_key ILIKE 'mylead_%'
      OR p_key ILIKE 'tradedoubler_%'
      OR p_key ILIKE 'affiliate_%'
      OR p_key ILIKE 'affiliate_postback_secret%'
      OR p_key ILIKE 'sp_api_%'
      OR p_key IN (
        'm2m_api_key',
        'm2m_api_login',
        'm2m_api_password',
        'sp_api_token'
      )
    );
$$;

DROP POLICY IF EXISTS settings_select ON public.site_settings;

CREATE POLICY settings_select ON public.site_settings
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR NOT public.site_setting_is_sensitive(setting_key)
  );