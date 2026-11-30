/*
# Admin user editing (server-side)

1. Summary
- Allows administrators to edit and save member data (personal data, points
  balance, membership level, moderator flag, block status) from the admin panel.
- Until now the browser-side update failed, because row-level security only
  lets a user modify their own profile, and the anti-fraud trigger blocks
  direct changes to balances and privileges.

2. New Functions
- `admin_update_user(p_user_id uuid, p_data jsonb)` — SECURITY DEFINER.
  Verifies the CALLER is an admin via `is_admin()`, then applies only the
  explicitly whitelisted columns: personal data fields, points_balance,
  membership_level, is_moderator, is_blocked. Points balance changes are
  mirrored to `points_history` so the member's history stays consistent.
  The guard trigger is bypassed with the existing `app.bypass_guard` setting
  inside this controlled, admin-only path.

3. Security
- EXECUTE revoked from PUBLIC/anon, granted to `authenticated` (the function
  itself checks `is_admin()` on every call).
- Actors are derived from `auth.uid()`, never from parameters.
- Column types are cast from jsonb explicitly; unknown keys in p_data are
  ignored, so a forged payload cannot touch other columns.
*/

CREATE OR REPLACE FUNCTION public.admin_update_user(p_user_id uuid, p_data jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
v_old points_history%ROWTYPE;
v_old_balance integer;
v_new_balance integer;
v_delta integer;
BEGIN
IF NOT public.is_admin() THEN
RAISE EXCEPTION 'Not authorized.';
END IF;

SELECT points_balance INTO v_old_balance
FROM public.user_profiles WHERE id = p_user_id;
IF NOT FOUND THEN
RAISE EXCEPTION 'User not found.';
END IF;

PERFORM set_config('app.bypass_guard', 'on', true);

UPDATE public.user_profiles SET
first_name      = COALESCE(public.admin_update_user.p_data->>'first_name', first_name),
last_name       = COALESCE(public.admin_update_user.p_data->>'last_name', last_name),
phone_number    = COALESCE(public.admin_update_user.p_data->>'phone_number', phone_number),
street_address  = COALESCE(public.admin_update_user.p_data->>'street_address', street_address),
postal_code     = COALESCE(public.admin_update_user.p_data->>'postal_code', postal_code),
city            = COALESCE(public.admin_update_user.p_data->>'city', city),
country         = COALESCE(public.admin_update_user.p_data->>'country', country),
date_of_birth   = COALESCE((public.admin_update_user.p_data->>'date_of_birth')::date, date_of_birth),
points_balance  = COALESCE((public.admin_update_user.p_data->>'points_balance')::integer, points_balance),
membership_level= COALESCE((public.admin_update_user.p_data->>'membership_level')::integer, membership_level),
is_moderator    = COALESCE((public.admin_update_user.p_data->>'is_moderator')::boolean, is_moderator),
is_blocked      = COALESCE((public.admin_update_user.p_data->>'is_blocked')::boolean, is_blocked),
updated_date    = now()
WHERE id = p_user_id
RETURNING points_balance INTO v_new_balance;

PERFORM set_config('app.bypass_guard', 'off', true);

v_delta := v_new_balance - v_old_balance;
IF v_delta <> 0 THEN
INSERT INTO public.points_history (user_id, amount, type, description, balance_after)
VALUES (p_user_id, v_delta, 'admin_adjustment',
'Korekta administratora', v_new_balance);
END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_update_user(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_user(uuid, jsonb) TO authenticated;