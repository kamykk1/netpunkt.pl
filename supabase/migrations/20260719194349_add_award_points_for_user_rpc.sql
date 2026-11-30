/*
# Add server-side award_points_for_user RPC for edge functions

## Problem
The partner-postback edge function awards points by directly UPDATE-ing
user_profiles.points_balance with the service role key. The
guard_user_profile_fields() trigger fires on that UPDATE and raises an
exception (it cannot see the app.bypass_guard GUC set by award_points,
and is_admin() is false for the service role), so confirmed partner
transactions never actually credit the user.

The existing award_points() RPC uses auth.uid() to identify the user,
which is NULL when called from an edge function using the service role
key. So we need a sibling function that takes an explicit user_id.

## Fix
Create award_points_for_user(p_user_id, p_amount, p_type, p_description,
p_reference_id) — SECURITY DEFINER, sets the app.bypass_guard GUC the
same way award_points does, increments points_balance +
total_points_earned for the given user, and inserts a points_history row.

## Security
- SECURITY DEFINER with fixed search_path = public, pg_temp.
- EXECUTE granted ONLY to service_role (NOT to anon or authenticated),
  so a frontend client with the anon key cannot call it to credit arbitrary
  users. Only edge functions using the service role key can invoke it.
- Validates p_amount > 0 and that the user profile exists.

## Tables modified
- None (no schema changes).
- points_history rows are inserted.
- user_profiles rows are updated.
*/

CREATE OR REPLACE FUNCTION public.award_points_for_user(
  p_user_id uuid,
  p_amount numeric,
  p_type text DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_reference_id text DEFAULT NULL
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_new_balance numeric;
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive.';
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', false);

  UPDATE public.user_profiles
    SET points_balance = points_balance + p_amount,
        total_points_earned = total_points_earned + p_amount,
        updated_date = now()
    WHERE id = p_user_id
    RETURNING points_balance INTO v_new_balance;

  IF NOT FOUND THEN
    PERFORM set_config('app.bypass_guard', 'off', false);
    RAISE EXCEPTION 'User profile not found: %', p_user_id;
  END IF;

  INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
  VALUES (p_user_id, p_amount, p_type, p_description, p_reference_id, v_new_balance);

  PERFORM set_config('app.bypass_guard', 'off', false);

  RETURN v_new_balance;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.award_points_for_user(uuid, numeric, text, text, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_points_for_user(uuid, numeric, text, text, text) TO service_role;
