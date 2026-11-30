/*
# Revert award_points to SECURITY DEFINER

## Problem
In the previous hardening, award_points was switched to SECURITY INVOKER.
But the new guard trigger now blocks ALL balance changes (including
decreases) from non-admin, non-bypass contexts. As INVOKER, award_points
runs as the authenticated user and cannot set app.bypass_guard, so the
trigger blocks the balance update.

## Fix
Switch award_points back to SECURITY DEFINER. It already validates
auth.uid() internally and only updates the caller's own row. EXECUTE
stays granted to authenticated (revoked from anon) so only signed-in
users can call it.
*/

CREATE OR REPLACE FUNCTION public.award_points(
  p_amount numeric,
  p_type text DEFAULT NULL::text,
  p_description text DEFAULT NULL::text,
  p_reference_id text DEFAULT NULL::text
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_new_balance numeric;
  v_new_total numeric;
  v_is_blocked boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive.';
  END IF;

  SELECT is_blocked INTO v_is_blocked
  FROM public.user_profiles
  WHERE id = v_user_id;

  IF v_is_blocked THEN
    RAISE EXCEPTION 'Account is blocked.';
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', false);

  UPDATE public.user_profiles
  SET points_balance = points_balance + p_amount,
      total_points_earned = total_points_earned + p_amount,
      updated_date = now()
  WHERE id = v_user_id
  RETURNING points_balance, total_points_earned INTO v_new_balance, v_new_total;

  IF NOT FOUND THEN
    PERFORM set_config('app.bypass_guard', 'off', false);
    RAISE EXCEPTION 'User profile not found.';
  END IF;

  INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
  VALUES (v_user_id, p_amount, p_type, p_description, p_reference_id, v_new_balance);

  PERFORM set_config('app.bypass_guard', 'off', false);

  RETURN v_new_balance;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.award_points(numeric, text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.award_points(numeric, text, text, text) TO authenticated;
