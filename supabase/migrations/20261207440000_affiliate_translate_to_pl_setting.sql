INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES (
  'affiliate_translate_to_pl',
  'true',
  'boolean',
  'affiliate',
  'Tłumaczenie nazw i opisów ofert partnerskich na polski przy imporcie (MyMemory: EN/DE/RU/FR/ES → PL)'
)
ON CONFLICT (setting_key) DO NOTHING;