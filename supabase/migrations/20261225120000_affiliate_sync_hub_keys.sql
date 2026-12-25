-- Klucze dla huba synchronizacji (WebPartners, Afin — przygotowanie pod API).
INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('cashback_sync_webepartners', 'false', 'boolean', 'cashback', 'Import cashback z WebPartners (gdy API gotowe)'),
  ('affiliate_sync_webepartners', 'false', 'boolean', 'affiliate', 'Import sklepu z WebPartners'),
  ('cashback_sync_afin', 'false', 'boolean', 'cashback', 'Import cashback z Afin'),
  ('affiliate_sync_afin', 'false', 'boolean', 'affiliate', 'Import sklepu z Afin'),
  ('cashback_sync_program_ids_webepartners', '', 'text', 'cashback', 'ID programów WebPartners'),
  ('cashback_sync_program_ids_afin', '', 'text', 'cashback', 'ID programów Afin'),
  ('webepartners_api_key', '', 'text', 'affiliate', 'Klucz API WebPartners'),
  ('afin_api_key', '', 'text', 'affiliate', 'Klucz API Afin')
ON CONFLICT (setting_key) DO NOTHING;