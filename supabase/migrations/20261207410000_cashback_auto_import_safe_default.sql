/*
  Domyślnie auto-import sklepów cashback bez automatycznej publikacji (zgodnie z edge cashback-sync).
  Nie wymusza zmiany u operatorów, którzy świadomie włączyli auto_import.
*/
INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES (
  'cashback_auto_import_stores',
  'false',
  'boolean',
  'cashback',
  'Dodawaj nowe programy z sync jako nieaktywne (wymaga zatwierdzenia admina)'
)
ON CONFLICT (setting_key) DO UPDATE SET
  description = EXCLUDED.description,
  updated_date = now()
WHERE public.site_settings.setting_value IS NULL OR btrim(public.site_settings.setting_value) = '';