/*
# Fix admin_update_user: qualify parameter references correctly

1. Summary
- The previous version of `admin_update_user` referenced its jsonb parameter
  as `public.admin_update_user.p_data`, which is invalid in PL/pgSQL and made
  every admin save fail with "missing FROM-clause entry". The function body
  now references the parameters directly.

2. Modified Functions
- `admin_update_user(p_user_id uuid, p_data jsonb)` — same whitelist as before
  (personal data, points_balance, membership_level, is_moderator, is_blocked),
  guard bypass local to the update, balance delta logged to points_history.

3. Security
- Unchanged: SECURITY DEFINER, checks `is_admin()` on the caller, EXECUTE
  granted only to `authenticated`, revoked from PUBLIC/anon.
*/

CREATE OR REPLACE FUNCTION public.admin_update_user(p_user_id uuid, p_data jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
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
first_name      = COALESCE(p_data->>'first_name', first_name),
last_name       = COALESCE(p_data->>'last_name', last_name),
phone_number    = COALESCE(p_data->>'phone_number', phone_number),
street_address  = COALESCE(p_data->>'street_address', street_address),
postal_code     = COALESCE(p_data->>'postal_code', postal_code),
city            = COALESCE(p_data->>'city', city),
country         = COALESCE(p_data->>'country', country),
date_of_birth   = COALESCE((p_data->>'date_of_birth')::date, date_of_birth),
points_balance  = COALESCE((p_data->>'points_balance')::integer, points_balance),
membership_level= COALESCE((p_data->>'membership_level')::integer, membership_level),
is_moderator    = COALESCE((p_data->>'is_moderator')::boolean, is_moderator),
is_blocked      = COALESCE((p_data->>'is_blocked')::boolean, is_blocked),
updated_date    = now()
WHERE id = p_user_id
RETURNING points_balance INTO v_new_balance;

IF NOT FOUND THEN
PERFORM set_config('app.bypass_guard', 'off', true);
RAISE EXCEPTION 'User not found.';
END IF;

PERFORM set_config('app.bypass_guard', 'off', true);

v_delta := v_new_balance - v_old_balance;
IF v_delta <> 0 THEN
INSERT INTO public.points_history (user_id, amount, type, description, balance_after)
VALUES (p_user_id, v_delta, 'admin_adjustment', 'Korekta administratora', v_new_balance);
END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_update_user(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_user(uuid, jsonb) TO authenticated;