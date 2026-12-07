/*
  Centrum finansowe: ComperiaLead zamiast Money2Money w UI.
*/

-- Naprawa triggera URL (na prod starsza wersja odwoływała się do NEW.url przy INSERT partner_programs).
CREATE OR REPLACE FUNCTION public.guard_safe_http_url()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF TG_TABLE_NAME = 'advertisements' THEN
    IF NOT public.is_safe_http_url(NEW.url) THEN
      RAISE EXCEPTION 'Ad URL must be empty or start with http:// or https://';
    END IF;
  ELSIF TG_TABLE_NAME = 'partner_programs' THEN
    IF NOT public.is_safe_http_url(NEW.tracking_url) THEN
      RAISE EXCEPTION 'Tracking URL must be empty or start with http:// or https://';
    END IF;
    IF NOT public.is_safe_http_url(NEW.api_url) THEN
      RAISE EXCEPTION 'API URL must be empty or start with http:// or https://';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('cl_enabled', 'false', 'boolean', 'comperialead', 'Integracja ComperiaLead w Centrum finansowym'),
  ('cl_xml_feed_url', '', 'text', 'comperialead', 'URL feedu XML z panelu ComperiaLead'),
  ('cl_display_name', 'ComperiaLead.pl', 'text', 'comperialead', 'Nazwa partnera w UI'),
  ('cl_referral_param', 'subid', 'text', 'comperialead', 'Parametr URL śledzenia poleceń')
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO public.partner_programs (slug, name, network, is_enabled, api_url, default_points_per_action, points_multiplier, status)
SELECT v.slug, v.name, v.network, v.is_enabled, v.api_url, v.default_points, v.multiplier, v.status
FROM (VALUES
  ('comperialead'::text, 'ComperiaLead.pl'::text, 'comperialead'::text, false, 'https://www.comperialead.pl'::text, 150, 1::numeric, 'active'::text)
) AS v(slug, name, network, is_enabled, api_url, default_points, multiplier, status)
WHERE NOT EXISTS (SELECT 1 FROM public.partner_programs pp WHERE pp.slug = v.slug);

UPDATE public.partner_programs
SET name = 'ComperiaLead.pl', network = 'comperialead', api_url = COALESCE(NULLIF(api_url, ''), 'https://www.comperialead.pl')
WHERE slug = 'comperialead';

UPDATE public.partner_programs SET is_enabled = false WHERE slug = 'money2money';

INSERT INTO public.partner_product_rules (partner_slug, action_type, action_label, points_awarded, min_value_pln, is_active)
SELECT v.slug, v.action_type, v.action_label, v.points, v.min_pln, true
FROM (VALUES
  ('comperialead', 'loan', 'Kredyt gotówkowy', 500, 0),
  ('comperialead', 'account', 'Konto bankowe', 200, 0),
  ('comperialead', 'mortgage', 'Kredyt hipoteczny', 1000, 0),
  ('comperialead', 'investment', 'Lokata / inwestycja', 250, 0),
  ('comperialead', 'lead', 'Oferta ComperiaLead', 150, 0)
) AS v(slug, action_type, action_label, points, min_pln)
WHERE NOT EXISTS (
  SELECT 1 FROM public.partner_product_rules r
  WHERE r.partner_slug = v.slug AND r.action_type = v.action_type
);

-- Sekretny feed + publiczne przełączniki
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
      OR p_key = 'cl_xml_feed_url'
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
      OR (p_key LIKE 'cl_%' AND p_key NOT IN ('cl_enabled', 'cl_display_name', 'cl_referral_param'))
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
        'cl_enabled',
        'cl_display_name',
        'cl_referral_param',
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