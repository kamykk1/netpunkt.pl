/*
  # F12 — secret settings are no longer readable by every signed-in member

  `site_settings` is the app-wide configuration table and the browser reads it
  constantly, so the table grant stays. Instead the SELECT policy now hides the
  rows whose key names a credential (API key, secret, token, password) from
  everyone except admins. Display/toggle keys such as m2m_enabled remain public.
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
      OR setting_key IN ('m2m_api_key', 'm2m_api_login', 'm2m_api_password', 'sp_api_token')
    )
  );
