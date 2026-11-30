/*
# Kurs punktowy w cashback_set_tx_status

Zamienia stałą "1 PLN = 100 pkt" na kurs z ustawienia `cashback_point_rate`
(ustawianego w panelu admina). Reszta logiki funkcji bez zmian.
*/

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

  -- Kurs wartości: 1 PLN cashbacku = cashback_point_rate pkt (ustawia admin)
  BEGIN
    v_rate := (SELECT NULLIF(setting_value, '')::numeric
                 FROM site_settings WHERE setting_key = 'cashback_point_rate');
  EXCEPTION WHEN OTHERS THEN
    v_rate := NULL;
  END;
  IF v_rate IS NULL OR v_rate <= 0 THEN v_rate := 100; END IF;

  v_points := floor(v_tx.cashback_amount * v_rate)::numeric;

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

    -- 10% prowizji dla polecającego (poziom 1)
    SELECT p.id INTO v_referrer_id
      FROM user_profiles p
      JOIN user_profiles u ON u.referred_by = p.referral_code
     WHERE u.id = v_tx.user_id AND p.referral_code IS NOT NULL
     LIMIT 1;

    IF v_referrer_id IS NOT NULL AND v_points > 0 THEN
      v_ref_points := floor(v_points * 0.10);
      IF v_ref_points > 0 THEN
        PERFORM award_points_for_user(v_referrer_id, v_ref_points, 'cashback_referral',
          '10% prowizji od cashbacku poleconego użytkownika', p_tx_id::text);
        UPDATE user_profiles
           SET referral_earnings = referral_earnings + v_ref_points
         WHERE id = v_referrer_id;
      END IF;
    END IF;

    RETURN jsonb_build_object('status', 'approved', 'points', v_points, 'referrer_points', v_ref_points);
  ELSE
    -- declined: only pending counts were added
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
