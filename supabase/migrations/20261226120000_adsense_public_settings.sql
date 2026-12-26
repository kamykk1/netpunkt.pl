-- AdSense: publiczne klucze UI, ads.txt, przypomnienie że przychód nie idzie do użytkowników

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('adsense_slot_landing', '', 'text', 'ads', 'AdSense: slot jednostki na stronie głównej (publiczna treść)'),
  ('adsense_show_landing', 'true', 'boolean', 'ads', 'Pokaż jednostkę AdSense na stronie głównej'),
  ('adsense_ads_txt_extra', '', 'text', 'ads', 'Dodatkowe linie pliku ads.txt (opcjonalnie)')
ON CONFLICT (setting_key) DO NOTHING;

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
      'landing_page_config',
      'cashback_point_rate',
      'cashback_user_share_percent',
      'cashback_page_config',
      'financial_contests_banner_enabled',
      'adsense_enabled',
      'adsense_client',
      'adsense_slot_landing',
      'adsense_show_landing',
      'adsense_ads_txt_extra'
    ]::text[]);
$$;

CREATE OR REPLACE FUNCTION public.site_setting_member_key_allowed(p_key text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(p_key, '') <> ''
    AND NOT public.site_setting_is_sensitive(p_key)
    AND (
      public.public_site_setting_key_allowed(p_key)
      OR p_key ~ '^section_[a-z0-9_]+_enabled$'
      OR p_key ~ '^daily_bonus_[a-z0-9_]+$'
      OR p_key ~ '^scratch_[a-z0-9_]+$'
      OR p_key ~ '^adsense_[a-z0-9_]+$'
      OR p_key ~ '^games_pre_ad_[a-z0-9_]+$'
      OR p_key IN (
        'wheel_cooldown_hours',
        'wheel_segments',
        'wheel_enabled',
        'event_multiplier',
        'referral_bonus_percent',
        'point_rate',
        'm2m_enabled',
        'm2m_display_name',
        'sp_enabled',
        'td_enabled',
        'reward_catalog_enabled',
        'reward_catalog_title',
        'advertiser_topup_auto_credit',
        'min_withdrawal_points',
        'max_daily_ad_views',
        'games_pre_ad_enabled',
        'games_pre_ad_source',
        'games_pre_ad_duration',
        'games_pre_ad_must_watch',
        'games_pre_ad_allow_skip',
        'games_pre_ad_show_multiplayer'
      )
    );
$$;