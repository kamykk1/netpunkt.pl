-- Ekonomia netpunktów pod zysk (wariant konserwatywny) + polecenie cashback z ustawień

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description, updated_date)
VALUES
  ('point_rate', '0.01', 'number', 'points', 'Wartość 1 netpunktu w PLN (wypłata)', now()),
  ('min_withdrawal_points', '3000', 'number', 'payments', 'Minimalna wypłata w netpunktach', now()),
  ('referral_bonus_percent', '5', 'number', 'referrals', 'Udział poleconego z punktów cashback L1 (%)', now()),
  ('referral_bonus_level2', '2', 'number', 'referrals', 'MLM poziom 2 (%)', now()),
  ('referral_bonus_level3', '0', 'number', 'referrals', 'MLM poziom 3 (%)', now()),
  ('registration_bonus', '50', 'number', 'points', 'Bonus za rejestrację (netpunkty)', now()),
  ('max_daily_ads', '15', 'number', 'points', 'Maks. reklam dziennie na użytkownika', now()),
  ('cashback_user_share_percent', '40', 'number', 'cashback', 'Udział użytkownika w prowizji sieci (%)', now()),
  ('cashback_point_rate', '100', 'number', 'cashback', '1 PLN udziału cashback = X netpunktów', now()),
  ('offerwall_points_per_usd', '200', 'number', 'offerwall', 'Netpunkty za 1 USD payout (gdy brak points w postbacku)', now()),
  ('daily_bonus_day_1', '15', 'integer', 'daily_bonus', 'Bonus dzienny dzień 1', now()),
  ('daily_bonus_day_2', '20', 'integer', 'daily_bonus', 'Bonus dzienny dzień 2', now()),
  ('daily_bonus_day_3', '25', 'integer', 'daily_bonus', 'Bonus dzienny dzień 3', now()),
  ('daily_bonus_day_4', '30', 'integer', 'daily_bonus', 'Bonus dzienny dzień 4', now()),
  ('daily_bonus_day_5', '35', 'integer', 'daily_bonus', 'Bonus dzienny dzień 5', now()),
  ('daily_bonus_day_6', '40', 'integer', 'daily_bonus', 'Bonus dzienny dzień 6', now()),
  ('daily_bonus_day_7', '50', 'integer', 'daily_bonus', 'Bonus dzienny dzień 7', now())
ON CONFLICT (setting_key) DO UPDATE SET
  setting_value = EXCLUDED.setting_value,
  setting_type = EXCLUDED.setting_type,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  updated_date = now();

CREATE OR REPLACE FUNCTION public.cashback_set_tx_status(
  p_tx_id uuid,
  p_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tx record;
  v_referrer_id uuid;
  v_points numeric;
  v_ref_points numeric := 0;
  v_rate numeric;
  v_ref_pct numeric;
BEGIN
  IF p_status NOT IN ('approved', 'declined') THEN
    RAISE EXCEPTION 'Invalid status: %', p_status;
  END IF;

  SELECT * INTO v_tx FROM cashback_tx WHERE id = p_tx_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found: %', p_tx_id;
  END IF;

  IF v_tx.status = p_status THEN
    RETURN jsonb_build_object('status', v_tx.status, 'points', 0, 'referrer_points', 0);
  END IF;

  IF v_tx.status = 'approved' AND p_status = 'pending' THEN
    RAISE EXCEPTION 'Cannot move approved transaction back to pending';
  END IF;

  BEGIN
    v_rate := (SELECT NULLIF(setting_value, '')::numeric
                 FROM site_settings WHERE setting_key = 'cashback_point_rate');
  EXCEPTION WHEN OTHERS THEN
    v_rate := NULL;
  END;
  IF v_rate IS NULL OR v_rate <= 0 THEN v_rate := 100; END IF;

  v_points := floor(v_tx.cashback_amount * v_rate)::numeric;

  BEGIN
    v_ref_pct := (SELECT NULLIF(setting_value, '')::numeric
                    FROM site_settings WHERE setting_key = 'referral_bonus_percent');
  EXCEPTION WHEN OTHERS THEN
    v_ref_pct := NULL;
  END;
  IF v_ref_pct IS NULL OR v_ref_pct < 0 THEN v_ref_pct := 5; END IF;
  IF v_ref_pct > 50 THEN v_ref_pct := 50; END IF;

  IF p_status = 'approved' THEN
    UPDATE user_profiles
       SET cashback_pending = GREATEST(cashback_pending - v_tx.cashback_amount, 0),
           cashback_confirmed = cashback_confirmed + v_tx.cashback_amount
     WHERE id = v_tx.user_id;

    UPDATE cashback_tx
       SET status = 'approved', approved_at = now(), updated_at = now()
     WHERE id = p_tx_id;

    IF v_points > 0 THEN
      PERFORM award_points_for_user(v_tx.user_id, v_points, 'cashback',
        'Cashback zatwierdzony', p_tx_id::text);
    END IF;

    SELECT p.id INTO v_referrer_id
      FROM user_profiles p
      JOIN user_profiles u ON u.referred_by = p.referral_code
     WHERE u.id = v_tx.user_id AND p.referral_code IS NOT NULL
     LIMIT 1;

    IF v_referrer_id IS NOT NULL AND v_points > 0 THEN
      v_ref_points := floor(v_points * v_ref_pct / 100);
      IF v_ref_points > 0 THEN
        PERFORM award_points_for_user(v_referrer_id, v_ref_points, 'cashback_referral',
          format('%s%% od netpunktów cashbacku poleconego', v_ref_pct::text), p_tx_id::text);
        UPDATE user_profiles
           SET referral_earnings = referral_earnings + v_ref_points
         WHERE id = v_referrer_id;
      END IF;
    END IF;

    RETURN jsonb_build_object('status', 'approved', 'points', v_points, 'referrer_points', v_ref_points);
  ELSE
    IF v_tx.status = 'pending' THEN
      UPDATE user_profiles
         SET cashback_pending = GREATEST(cashback_pending - v_tx.cashback_amount, 0)
       WHERE id = v_tx.user_id;
    ELSE
      UPDATE user_profiles
         SET cashback_confirmed = GREATEST(cashback_confirmed - v_tx.cashback_amount, 0)
       WHERE id = v_tx.user_id;
    END IF;

    UPDATE cashback_tx
       SET status = 'declined', updated_at = now()
     WHERE id = p_tx_id;

    RETURN jsonb_build_object('status', 'declined', 'points', 0, 'referrer_points', 0);
  END IF;
END;
$$;