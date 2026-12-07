/*
  Literaki (multiplayer) + widoczność ofert katalogowych ComperiaLead.
*/
UPDATE public.partner_programs
SET is_enabled = true, api_url = COALESCE(NULLIF(api_url, ''), 'https://www.comperialead.pl')
WHERE slug = 'comperialead';

UPDATE public.site_settings
SET setting_value = 'true', updated_date = now()
WHERE setting_key = 'cl_enabled' AND setting_value = 'false';

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('games_literaki_enabled', 'true', 'boolean', 'games', 'Gra multiplayer Literaki (zagraj z innymi)')
ON CONFLICT (setting_key) DO NOTHING;