/*
  Ukryj dane API webepartners.pl i Afin przed zwykłymi członkami (SELECT w site_settings).
  Admini nadal widzą wszystko; formularz ładuje je przez admin_get_site_settings.
*/

DROP POLICY IF EXISTS settings_select ON public.site_settings;

CREATE POLICY settings_select ON public.site_settings
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR NOT (
      setting_key ILIKE '%api_key%'
      OR setting_key ILIKE '%api_token%'
      OR setting_key ILIKE '%secret%'
      OR setting_key ILIKE '%password%'
      OR setting_key ILIKE '%private_key%'
      OR setting_key ILIKE '%client_id%'
      OR setting_key ILIKE '%client_secret%'
      OR (
        setting_key ILIKE '%token%'
        AND setting_key NOT IN ('cashback_sync_priority')
      )
      OR setting_key ILIKE 'admitad_%'
      OR setting_key ILIKE 'awin_%'
      OR setting_key ILIKE 'mylead_%'
      OR setting_key ILIKE 'tradedoubler_%'
      OR setting_key ILIKE 'affiliate_%'
      OR setting_key ILIKE 'webepartners_%'
      OR setting_key ILIKE 'afin_%'
      OR setting_key IN ('m2m_api_key', 'm2m_api_login', 'm2m_api_password', 'sp_api_token')
    )
  );