/*
# Fix cashback_set_tx_status: poprawka referrera + zwrot punktów z historią

1. Zmiany
   - `cashback_set_tx_status`: usunięta błędna logika bloku IF; referrer
     wyznaczany jednym zapytaniem (join po referral_code).
   - `cashback_decide_payout`: odrzucenie wypłaty zapisuje zwrot punktów
     w `points_history` (typ 'cashback_payout_refund') zamiast hackownia
     z pustym awardem.

2. Bez zmian
   - Schemat tabel, granty, polityki — bez zmian.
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

  v_points := floor(v_tx.cashback_amount * 100)::numeric; -- 1 PLN cashback = 100 pkt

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

    -- 10% prowizji dla polecającego: referred_by trzyma referral_code polecającego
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

CREATE OR REPLACE FUNCTION public.cashback_decide_payout(
  p_payout_id uuid,
  p_decision text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payout record;
BEGIN
  IF p_decision NOT IN ('paid', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision: %', p_decision;
  END IF;

  SELECT * INTO v_payout FROM cashback_payouts WHERE id = p_payout_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payout not found: %', p_payout_id;
  END IF;
  IF v_payout.status <> 'requested' THEN
    RAISE EXCEPTION 'Payout already decided: %', v_payout.status;
  END IF;

  UPDATE cashback_payouts
     SET status = p_decision, admin_note = p_note, decided_at = now(), points_spent = true
   WHERE id = p_payout_id;

  IF p_decision = 'rejected' THEN
    UPDATE user_profiles
       SET points_balance = points_balance + v_payout.amount,
           total_withdrawn = GREATEST(total_withdrawn - v_payout.amount, 0),
           updated_date = now()
     WHERE id = v_payout.user_id;

    INSERT INTO points_history (user_id, amount, type, description, reference_id)
    VALUES (v_payout.user_id, v_payout.amount, 'cashback_payout_refund',
      'Zwrot zablokowanych punktów z odrzuconej wypłaty cashback', p_payout_id::text);
  END IF;

  RETURN jsonb_build_object('status', p_decision, 'amount', v_payout.amount);
END;
$$;
