/*
  # site_settings — biała lista dla członków, nie czarna lista sekretów

  Zalogowani użytkownicy widzą wyłącznie klucze potrzebne UI (sekcje, gry, stawki).
  Sekrety i integracje API — tylko admin (is_admin). Anon nie ma SELECT na tabelę.
*/

CREATE OR REPLACE FUNCTION public.site_setting_is_sensitive(p_key text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(p_key, '') <> ''
    AND (
      p_key ILIKE '%api_key%'
      OR p_key ILIKE '%api_token%'
      OR p_key ILIKE '%secret%'
      OR p_key ILIKE '%password%'
      OR p_key ILIKE '%private_key%'
      OR p_key ILIKE '%client_id%'
      OR p_key ILIKE '%client_secret%'
      OR p_key ILIKE '%webhook%'
      OR p_key ILIKE '%credential%'
      OR p_key ILIKE '%postback%'
      OR (
        p_key ILIKE '%token%'
        AND p_key NOT IN ('cashback_sync_priority')
      )
      OR p_key ILIKE 'admitad_%'
      OR p_key ILIKE 'awin_%'
      OR p_key ILIKE 'mylead_%'
      OR p_key ILIKE 'tradedoubler_%'
      OR p_key ILIKE 'affiliate_%'
      OR p_key ILIKE 'affiliate_postback_secret%'
      OR p_key ILIKE 'sp_api_%'
      OR p_key ILIKE 'smtp_%'
      OR (p_key LIKE 'm2m_%' AND p_key NOT IN ('m2m_enabled', 'm2m_display_name'))
      OR p_key IN (
        'm2m_api_key',
        'm2m_api_login',
        'm2m_api_password',
        'm2m_partner_id',
        'm2m_api_url',
        'm2m_referral_param',
        'm2m_sync_days',
        'sp_api_token'
      )
    );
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
        'max_daily_ad_views'
      )
    );
$$;

REVOKE SELECT ON TABLE public.site_settings FROM anon;

DROP POLICY IF EXISTS settings_select ON public.site_settings;

CREATE POLICY settings_select ON public.site_settings
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.site_setting_member_key_allowed(setting_key)
  );

CREATE OR REPLACE FUNCTION public.get_public_site_settings(p_keys text[])
RETURNS TABLE(setting_key text, setting_value text)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT s.setting_key, s.setting_value
  FROM public.site_settings s
  WHERE s.setting_key = ANY(p_keys)
    AND public.public_site_setting_key_allowed(s.setting_key)
    AND NOT public.site_setting_is_sensitive(s.setting_key);
$$;

-- Anon nadal nie czyta site_settings; partner_programs bez zmian (kolumny api_* wykluczone wcześniej).

REVOKE EXECUTE ON FUNCTION public.admin_award_points(uuid, numeric, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_award_points(uuid, numeric, text, uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.generate_random_login(integer) FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.award_points_for_user(uuid, numeric, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_points_for_user(uuid, numeric, text, text, text) TO service_role;