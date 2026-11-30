/*
# Update Money2Money integration settings for official API

1. Purpose
- Align the Money2Money configuration with the official publisher API documented at api.money2money.com.pl.
- Store publisher login and password fields used to obtain a Bearer token from POST /authorization.
- Store the synchronization window used when importing confirmed provisions from GET /provision.

2. Settings
- `m2m_api_url`: changes the default API base URL to https://api.money2money.com.pl.
- `m2m_api_login`: publisher login used by the server-side authorization request.
- `m2m_api_password`: publisher password used by the server-side authorization request.
- `m2m_sync_days`: number of recent days scanned during provision synchronization.

3. Security
- Credentials remain in the existing admin-only site settings area and are read only by the server-side Edge Function.
- No public table, policy, or client-side credential access is added.
- Existing `m2m_api_key` remains supported as an optional pre-issued Bearer token.

4. Data safety
- This migration only inserts missing settings or updates the default URL; it does not delete or rename data.
*/

INSERT INTO public.site_settings (setting_key, setting_value, category, description)
SELECT 'm2m_api_url', 'https://api.money2money.com.pl', 'm2m', 'Oficjalny URL API Money2Money'
WHERE NOT EXISTS (SELECT 1 FROM public.site_settings WHERE setting_key = 'm2m_api_url');

INSERT INTO public.site_settings (setting_key, setting_value, category, description)
SELECT 'm2m_api_login', '', 'm2m', 'Login wydawcy do autoryzacji Money2Money'
WHERE NOT EXISTS (SELECT 1 FROM public.site_settings WHERE setting_key = 'm2m_api_login');

INSERT INTO public.site_settings (setting_key, setting_value, category, description)
SELECT 'm2m_api_password', '', 'm2m', 'Hasło wydawcy do autoryzacji Money2Money'
WHERE NOT EXISTS (SELECT 1 FROM public.site_settings WHERE setting_key = 'm2m_api_password');

INSERT INTO public.site_settings (setting_key, setting_value, category, description)
SELECT 'm2m_sync_days', '30', 'm2m', 'Liczba dni pobieranych podczas synchronizacji prowizji'
WHERE NOT EXISTS (SELECT 1 FROM public.site_settings WHERE setting_key = 'm2m_sync_days');

UPDATE public.site_settings
SET setting_value = 'https://api.money2money.com.pl'
WHERE setting_key = 'm2m_api_url'
  AND setting_value IN ('', 'https://money2money.com.pl');