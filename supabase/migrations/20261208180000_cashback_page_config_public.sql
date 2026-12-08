-- Konfiguracja układu strony Cashback (publiczny odczyt treści, zapis tylko admin).

CREATE OR REPLACE FUNCTION public.public_site_setting_key_allowed(p_key text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(p_key, '') <> ''
    AND p_key = ANY(ARRAY[
      'landing_hero_top',
      'landing_hero_main',
      'landing_hero_bottom',
      'landing_hero_badge',
      'landing_cta_title',
      'landing_cta_text',
      'landing_stat_1',
      'landing_stat_2',
      'landing_stat_3',
      'landing_stat_4',
      'landing_step_1',
      'landing_step_2',
      'landing_step_3',
      'cashback_point_rate',
      'cashback_user_share_percent',
      'cashback_page_config',
      'financial_contests_banner_enabled'
    ]::text[]);
$$;

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES (
  'cashback_page_config',
  '{"sectionOrder":["wallet","featured","how_it_works","stores","faq","transactions","payouts"]}',
  'json',
  'cashback',
  'Kolejność sekcji i teksty strony Cashback (JSON)'
)
ON CONFLICT (setting_key) DO NOTHING;