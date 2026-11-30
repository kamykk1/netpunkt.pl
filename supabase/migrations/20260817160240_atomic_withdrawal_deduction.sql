/*
  # F14 — withdrawals deduct the balance atomically

  The previous flow read the balance, then wrote balance-minus-amount. Two
  concurrent requests both read the same starting balance and both succeeded,
  so a member could withdraw more than they held. This single statement makes
  the deduction conditional on the balance still being sufficient, and returns
  NULL when it is not.
*/

CREATE OR REPLACE FUNCTION public.withdraw_points_for_user(
  p_user_id uuid,
  p_amount  numeric,
  p_reference_id text DEFAULT NULL
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_new_balance numeric;
BEGIN
  IF p_user_id IS NULL OR p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Invalid withdrawal request.';
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);

  UPDATE public.user_profiles
     SET points_balance = points_balance - p_amount,
         total_withdrawn = COALESCE(total_withdrawn, 0) + p_amount,
         updated_date = now()
   WHERE id = p_user_id
     AND COALESCE(points_balance, 0) >= p_amount
     AND COALESCE(is_blocked, false) = false
  RETURNING points_balance INTO v_new_balance;

  IF v_new_balance IS NULL THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.points_history
    (user_id, amount, balance_after, type, description, reference_id, created_by)
  VALUES
    (p_user_id, -p_amount, v_new_balance, 'withdrawal',
     'Wypłata ' || p_amount::text || ' pkt', p_reference_id, p_user_id);

  RETURN v_new_balance;
END;
$function$;

REVOKE ALL ON FUNCTION public.withdraw_points_for_user(uuid, numeric, text) FROM PUBLIC, anon, authenticated;
