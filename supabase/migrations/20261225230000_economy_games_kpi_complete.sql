-- Dokończenie ekonomii: korekta pending cashback, reguły partnerów/SP, reklamy, KPI admina (+20% FC w financial_point_rules)

-- Ujednolicenie sp_points z netpunktEconomy (kurs 0,01 PLN)
INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description, updated_date)
VALUES
  ('sp_points_kredyt_gotowkowy', '2400', 'number', 'financial', 'netPunktów — kredyt gotówkowy', now()),
  ('sp_points_kredyt_konsolidacyjny', '2900', 'number', 'financial', 'netPunktów — kredyt konsolidacyjny', now()),
  ('sp_points_konto_osobiste', '1000', 'number', 'financial', 'netPunktów — konto osobiste', now()),
  ('sp_points_konto_firmowe', '1500', 'number', 'financial', 'netPunktów — konto firmowe', now()),
  ('sp_points_konto_oszczednosciowe', '750', 'number', 'financial', 'netPunktów — konto oszczędnościowe', now()),
  ('sp_points_lokata', '1200', 'number', 'financial', 'netPunktów — lokata', now()),
  ('sp_points_kredyt_hipoteczny', '7200', 'number', 'financial', 'netPunktów — kredyt hipoteczny', now()),
  ('ads_default_points_reward', '25', 'number', 'points', 'Domyślna nagroda netPunktów za reklamę PTC/PTR/PTV', now()),
  ('ads_max_points_reward', '150', 'number', 'points', 'Maks. nagroda netPunktów za jedną reklamę (Earn Ads)', now())
ON CONFLICT (setting_key) DO UPDATE SET
  setting_value = EXCLUDED.setting_value,
  description = EXCLUDED.description,
  updated_date = now();

-- Pending cashback: cashback_amount = pełna prowizja → udział użytkownika (%)
UPDATE public.cashback_tx ct
SET
  cashback_amount = round(
    ct.commission_amount * COALESCE(
      (SELECT NULLIF(trim(setting_value), '')::numeric / 100
         FROM public.site_settings
        WHERE setting_key = 'cashback_user_share_percent'),
      0.40
    ),
    2
  ),
  updated_at = now()
WHERE ct.status = 'pending'
  AND ct.commission_amount > 0
  AND abs(ct.cashback_amount - ct.commission_amount) < 0.02;

-- Reguły produktów partnerów (CPA / finanse) — skala pod point_rate 0,01
UPDATE public.partner_product_rules
SET
  points_awarded = CASE action_type
    WHEN 'loan' THEN 2400
    WHEN 'mortgage' THEN 7200
    WHEN 'account' THEN 1000
    WHEN 'investment' THEN 1200
    WHEN 'lead' THEN 600
    WHEN 'signup' THEN 400
    WHEN 'sale' THEN 1600
    WHEN 'credit_card' THEN 1200
    WHEN 'insurance' THEN 1000
    ELSE LEAST(20000, GREATEST(points_awarded, 500))
  END,
  updated_at = now()
WHERE is_active = true
  AND action_type IN ('loan', 'mortgage', 'account', 'investment', 'lead', 'signup', 'sale', 'credit_card', 'insurance');

-- financial_point_rules +20% względem poprzedniej skali
UPDATE public.financial_point_rules SET
  base_points = CASE product_type
    WHEN 'loan' THEN 960
    WHEN 'mortgage' THEN 4800
    WHEN 'lokata' THEN 1200
    WHEN 'credit_card' THEN 1440
    WHEN 'account' THEN 960
    WHEN 'insurance' THEN 1200
    WHEN 'investment' THEN 1200
    WHEN 'signup' THEN 480
    WHEN 'sale' THEN 1920
    WHEN 'lead' THEN 720
    ELSE base_points
  END,
  points_per_threshold = CASE product_type
    WHEN 'loan' THEN 1680
    WHEN 'mortgage' THEN 2400
    WHEN 'lokata' THEN 480
    WHEN 'investment' THEN 480
    ELSE points_per_threshold
  END,
  updated_date = now()
WHERE is_active = true;

-- Cap nagród za reklamy
UPDATE public.advertisements
SET points_reward = LEAST(points_reward, 150)
WHERE points_reward > 150;

CREATE OR REPLACE FUNCTION public.admin_economy_kpi()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_point_rate numeric := 0.01;
  v_cashback_rate numeric := 100;
  v_share_pct numeric := 40;
  v_balance bigint := 0;
  v_pending_tx bigint := 0;
  v_pending_comm numeric := 0;
  v_pending_cash numeric := 0;
  v_approved_cash numeric := 0;
  v_payment_pending bigint := 0;
  v_ads_active bigint := 0;
  v_ads_avg numeric := 0;
  v_legacy_pending bigint := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  BEGIN
    v_point_rate := COALESCE((SELECT NULLIF(trim(setting_value), '')::numeric FROM site_settings WHERE setting_key = 'point_rate'), 0.01);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  BEGIN
    v_cashback_rate := COALESCE((SELECT NULLIF(trim(setting_value), '')::numeric FROM site_settings WHERE setting_key = 'cashback_point_rate'), 100);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  BEGIN
    v_share_pct := COALESCE((SELECT NULLIF(trim(setting_value), '')::numeric FROM site_settings WHERE setting_key = 'cashback_user_share_percent'), 40);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;

  SELECT COALESCE(sum(COALESCE(points_balance, 0)), 0)::bigint INTO v_balance FROM user_profiles;

  SELECT count(*), COALESCE(sum(commission_amount), 0), COALESCE(sum(cashback_amount), 0)
    INTO v_pending_tx, v_pending_comm, v_pending_cash
    FROM cashback_tx WHERE status = 'pending';

  SELECT COALESCE(sum(cashback_amount), 0) INTO v_approved_cash
    FROM cashback_tx WHERE status = 'approved';

  SELECT count(*) INTO v_legacy_pending
    FROM cashback_tx
   WHERE status = 'pending'
     AND commission_amount > 0
     AND abs(cashback_amount - commission_amount) < 0.02;

  SELECT count(*), COALESCE(avg(points_reward), 0)
    INTO v_ads_active, v_ads_avg
    FROM advertisements
   WHERE status = 'active';

  BEGIN
    SELECT count(*) INTO v_payment_pending FROM payment_requests WHERE status = 'pending';
  EXCEPTION WHEN undefined_table THEN
    v_payment_pending := 0;
  END;

  RETURN jsonb_build_object(
    'point_rate', v_point_rate,
    'cashback_point_rate', v_cashback_rate,
    'cashback_user_share_percent', v_share_pct,
    'total_points_balance', v_balance,
    'liability_pln_est', round(v_balance * v_point_rate, 2),
    'cashback_pending_count', v_pending_tx,
    'cashback_pending_commission_pln', round(v_pending_comm, 2),
    'cashback_pending_user_share_pln', round(v_pending_cash, 2),
    'cashback_pending_np_if_approved', floor(v_pending_cash * v_cashback_rate),
    'cashback_approved_user_share_pln', round(v_approved_cash, 2),
    'cashback_legacy_full_commission_pending', v_legacy_pending,
    'payment_requests_pending', v_payment_pending,
    'ads_active_count', v_ads_active,
    'ads_avg_points_reward', round(v_ads_avg, 1)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_economy_kpi() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_economy_kpi() TO authenticated;