/*
# Add admin_award_points RPC
#
# Lets an admin (is_moderator = true) award or deduct points to/from any
# user, with a reason logged in points_history. Unlike the existing
# award_points_for_user (service-role only), this one is callable by
# authenticated admins through the REST API / supabase-js.
#
# Security:
# - SECURITY DEFINER, fixed search_path.
# - Checks public.is_admin() — raises if the caller is not an admin.
# - Sets app.bypass_guard so the user_profiles UPDATE passes the guard
#   trigger (which otherwise blocks balance increases).
# - p_amount can be negative for deductions.
# - Inserts a points_history row with type='admin_adjustment'.
*/

CREATE OR REPLACE FUNCTION public.admin_award_points(
  p_user_id uuid,
  p_amount numeric,
  p_reason text DEFAULT NULL
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_new_balance numeric;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only admins can award points.';
  END IF;

  IF p_amount = 0 THEN
    RAISE EXCEPTION 'Amount must be non-zero.';
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', false);

  UPDATE public.user_profiles
    SET points_balance = points_balance + p_amount,
        total_points_earned = total_points_earned + GREATEST(p_amount, 0),
        updated_date = now()
    WHERE id = p_user_id
    RETURNING points_balance INTO v_new_balance;

  IF NOT FOUND THEN
    PERFORM set_config('app.bypass_guard', 'off', false);
    RAISE EXCEPTION 'User profile not found: %', p_user_id;
  END IF;

  INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
  VALUES (p_user_id, p_amount, 'admin_adjustment',
          COALESCE(p_reason, CASE WHEN p_amount > 0 THEN 'Nagroda od administratora' ELSE 'Korekta administratora' END),
          'admin_' || auth.uid()::text, v_new_balance);

  PERFORM set_config('app.bypass_guard', 'off', false);

  RETURN v_new_balance;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_award_points(uuid, numeric, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_award_points(uuid, numeric, text) TO authenticated;
