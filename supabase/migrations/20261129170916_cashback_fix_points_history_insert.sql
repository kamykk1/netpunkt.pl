/*
# Fix points_history insert w cashback_decide_payout

1. Zmiana
   - `points_history` nie ma kolumny `balance_after` (insert w funkcji używał
     nieistniejącej kolumny). Poprawiono insert do rzeczywistych kolumn:
     user_id, amount, type, description, reference_id, created_date.
2. Bez zmian
   - Reszta logiki cashback_set_tx_status / cashback_decide_payout bez zmian.
*/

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

    INSERT INTO points_history (user_id, amount, type, description, reference_id, created_date)
    VALUES (v_payout.user_id, v_payout.amount, 'cashback_payout_refund',
      'Zwrot zablokowanych punktów z odrzuconej wypłaty cashback', p_payout_id::text, now());
  END IF;

  RETURN jsonb_build_object('status', p_decision, 'amount', v_payout.amount);
END;
$$;
