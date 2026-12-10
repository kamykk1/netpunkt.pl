-- Widoczność sklepu partnerskiego (AliExpress / Allegro) i tytuł strony.

INSERT INTO public.site_settings (setting_key, setting_value, description)
VALUES
  ('section_partner_shop_enabled', 'true', 'Pokaż sekcję Sklep partnerski w menu użytkownika'),
  ('partner_shop_title', 'Sklep partnerski', 'Tytuł strony /PartnerShop'),
  ('partner_shop_aliexpress_enabled', 'true', 'Pokaż oferty AliExpress na stronie sklepu partnerskiego'),
  ('partner_shop_allegro_enabled', 'true', 'Pokaż oferty Allegro na stronie sklepu partnerskiego')
ON CONFLICT (setting_key) DO NOTHING;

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
      OR p_key IN (
        'wheel_cooldown_hours',
        'wheel_segments',
        'wheel_enabled',
        'event_multiplier',
        'referral_bonus_percent',
        'point_rate',
        'm2m_enabled',
        'm2m_display_name',
        'cl_enabled',
        'cl_display_name',
        'cl_referral_param',
        'sp_enabled',
        'td_enabled',
        'reward_catalog_enabled',
        'reward_catalog_title',
        'partner_shop_title',
        'partner_shop_aliexpress_enabled',
        'partner_shop_allegro_enabled',
        'advertiser_topup_auto_credit',
        'min_withdrawal_points',
        'max_daily_ad_views'
      )
    );
$$;