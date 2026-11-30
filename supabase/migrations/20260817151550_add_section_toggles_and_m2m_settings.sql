/*
# Section Toggles + money2money.com.pl Integration Settings

## Changes
1. Seeds default site_settings for section toggles (all enabled by default)
2. Seeds default site_settings for money2money.com.pl integration

## Section toggles
Each section of the site can be enabled/disabled from the admin panel:
- section_dashboard_enabled, section_earnads_enabled, section_missions_enabled
- section_financial_center_enabled, section_shop_enabled, section_paidshop_enabled
- section_ranking_enabled, section_cashback_enabled, section_battlepass_enabled
- section_games_enabled, section_tournaments_enabled, section_contests_enabled
- section_referrals_enabled, section_profile_enabled, section_contact_enabled
- section_advertiser_enabled, section_pointshistory_enabled

## money2money.com.pl integration
- m2m_enabled: master toggle
- m2m_api_url: API base URL
- m2m_api_key: API key (stored as edge function secret, referenced here)
- m2m_partner_id: partner ID
- m2m_display_name: display name shown to users
- m2m_referral_param: parameter name for subid tracking

## Security
All settings use existing site_settings RLS (admin-only write, authenticated read).
*/

INSERT INTO site_settings (setting_key, setting_value, category, description) VALUES
  ('section_dashboard_enabled', 'true', 'sections', 'Panel główny'),
  ('section_earnads_enabled', 'true', 'sections', 'Zarabiaj (PTV)'),
  ('section_missions_enabled', 'true', 'sections', 'Misje'),
  ('section_financial_center_enabled', 'true', 'sections', 'Centrum finansowe'),
  ('section_shop_enabled', 'true', 'sections', 'Katalog nagród'),
  ('section_paidshop_enabled', 'true', 'sections', 'Sklep płatny'),
  ('section_ranking_enabled', 'true', 'sections', 'Ranking'),
  ('section_cashback_enabled', 'true', 'sections', 'Cashback'),
  ('section_battlepass_enabled', 'true', 'sections', 'Battle Pass'),
  ('section_games_enabled', 'true', 'sections', 'Gry'),
  ('section_tournaments_enabled', 'true', 'sections', 'Turnieje'),
  ('section_contests_enabled', 'true', 'sections', 'Konkursy'),
  ('section_referrals_enabled', 'true', 'sections', 'Program poleceń'),
  ('section_profile_enabled', 'true', 'sections', 'Profil'),
  ('section_contact_enabled', 'true', 'sections', 'Kontakt'),
  ('section_advertiser_enabled', 'true', 'sections', 'Panel reklamodawcy'),
  ('section_pointshistory_enabled', 'true', 'sections', 'Historia punktów'),
  ('m2m_enabled', 'false', 'm2m', 'Integracja money2money.com.pl włączona'),
  ('m2m_api_url', 'https://money2money.com.pl', 'm2m', 'URL API money2money.com.pl'),
  ('m2m_api_key', '', 'm2m', 'Klucz API money2money.com.pl'),
  ('m2m_partner_id', '', 'm2m', 'ID partnera money2money.com.pl'),
  ('m2m_display_name', 'money2money.com.pl', 'm2m', 'Nazwa wyświetlana partnera'),
  ('m2m_referral_param', 'subid', 'm2m', 'Parametr URL dla tracking subid')
ON CONFLICT DO NOTHING;
