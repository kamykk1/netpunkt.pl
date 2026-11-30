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
      OR setting_key ILIKE '%secret%'
      OR setting_key ILIKE '%token%'
      OR setting_key ILIKE '%password%'
      OR setting_key ILIKE '%private_key%'
    )
  );
