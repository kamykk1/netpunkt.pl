-- Treści prawne edytowalne w adminie + porzucanie pustych lobby (tylko host, 5 min TTL).

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('legal_privacy_html', '', 'html', 'legal', 'Polityka prywatności — treść HTML (pusta = domyślna w aplikacji)'),
  ('legal_terms_html', '', 'html', 'legal', 'Regulamin — treść HTML'),
  ('legal_privacy_lead', '', 'text', 'legal', 'Lead pod tytułem polityki prywatności'),
  ('legal_terms_lead', '', 'text', 'legal', 'Lead pod tytułem regulaminu'),
  ('legal_game_rules_json', '{}', 'json', 'legal', 'Nadpisania zasad gier: { "slug": { "title", "summary", "sections": [...] } }'),
  ('legal_documents_updated', '', 'text', 'legal', 'Data ostatniej aktualizacji dokumentów (tekst w stopce)')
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
      'adsense_ads_txt_extra',
      'legal_privacy_html',
      'legal_terms_html',
      'legal_privacy_lead',
      'legal_terms_lead',
      'legal_game_rules_json',
      'legal_documents_updated'
    ]::text[]);
$$;

CREATE OR REPLACE FUNCTION public.game_room_lobby_seated_count(gr public.game_rooms)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    NULLIF(
      jsonb_array_length(
        COALESCE(NULLIF(btrim(gr.game_state), '')::jsonb->'players', '[]'::jsonb)
      ),
      0
    ),
    CASE
      WHEN gr.player2_id IS NOT NULL AND btrim(gr.player2_id) <> '' THEN 2
      ELSE 1
    END
  )::integer;
$$;

CREATE OR REPLACE FUNCTION public.abandon_stale_game_rooms()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_count integer;
  v_min integer := public.game_waiting_room_ttl_minutes();
BEGIN
  UPDATE public.game_rooms gr
  SET status = 'abandoned', updated_date = now()
  WHERE gr.status = 'waiting'
    AND gr.created_date < now() - make_interval(mins => v_min)
    AND public.game_room_lobby_seated_count(gr) <= 1;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$fn$;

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
      OR p_key ~ '^legal_[a-z0-9_]+$'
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
        'games_pre_ad_show_multiplayer',
        'games_waiting_room_ttl_minutes'
      )
    );
$$;