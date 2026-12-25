INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES (
  'cashback_translate_to_pl',
  'true',
  'boolean',
  'cashback',
  'Automatyczne tłumaczenie nazw/opisów sklepów i kuponów na PL przy sync (bez kodów)'
)
ON CONFLICT (setting_key) DO NOTHING;