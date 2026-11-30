/*
  # SystemPartnerski.pl — per-category API keys + auto-sync

  Each of the 7 product categories has its own API key (X-Auth-Token header).
  Stats API key is separate. Settings stored in site_settings.
*/

-- Add unique index on setting_key for safe upserts
CREATE UNIQUE INDEX IF NOT EXISTS idx_site_settings_key_unique ON public.site_settings (setting_key);

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('sp_api_key_konto_osobiste',          '27f2a9a7d4c190abd066ba46fe36c686c9c923f4dbf5', 'text', 'systempartnerski', 'API SP — konta osobiste'),
  ('sp_api_key_konto_firmowe',           '482101c2550b3faa9cd9b2e9e7189ae93928e3d72519', 'text', 'systempartnerski', 'API SP — konta firmowe'),
  ('sp_api_key_kredyt_gotowkowy',        'f341f3d5171131b6d77212d4e1ac391f94c9c4092c38', 'text', 'systempartnerski', 'API SP — kredyty gotówkowe'),
  ('sp_api_key_kredyt_konsolidacyjny',   '93a30bf8461077aebc41910f34ad119124f5e65bd798', 'text', 'systempartnerski', 'API SP — kredyty konsolidacyjne'),
  ('sp_api_key_konto_oszczednosciowe',   '17f37930a5ac10cebe358e0254bb1e0c7ed2cd4c0c17', 'text', 'systempartnerski', 'API SP — konta oszczędnościowe'),
  ('sp_api_key_lokata',                  'bdb7a38dc6b691dac679668982b12d0f8f10afb70cfa', 'text', 'systempartnerski', 'API SP — lokaty'),
  ('sp_api_key_kredyt_hipoteczny',       '5469e90e1a1337b3eab8ef2d9887e5a8ae77f3f409ee', 'text', 'systempartnerski', 'API SP — kredyty hipoteczne'),
  ('sp_api_key_stats',                   'M1psNU9TOTF1ZTFDblQzYWQ0cFg3WG50',              'text', 'systempartnerski', 'API SP — statystyki'),
  ('sp_auto_sync_enabled', 'true', 'boolean', 'systempartnerski', 'Automatyczna synchronizacja ofert SP'),
  ('sp_last_sync_at', '', 'text', 'systempartnerski', 'Data ostatniej synchronizacji ofert SP')
ON CONFLICT (setting_key) DO UPDATE SET
  setting_value = EXCLUDED.setting_value,
  description = EXCLUDED.description,
  category = EXCLUDED.category;

UPDATE public.site_settings
SET description = 'DEPRECATED: użyj kluczy per-kategoria sp_api_key_*'
WHERE setting_key = 'sp_api_token';
