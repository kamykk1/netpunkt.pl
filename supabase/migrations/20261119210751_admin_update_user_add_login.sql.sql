/*
# Allow admin to set login in admin_update_user

1. Summary
- Extends the `admin_update_user` whitelist with the `login` column, so the
  administrator can edit the login from the admin panel. Uniqueness is
  enforced by the database index; a duplicate raises a clear error.

2. Modified Functions
- `admin_update_user(p_user_id uuid, p_data jsonb)` — adds
  `login = COALESCE(p_data->>'login', login)`.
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
login           = COALESCE(NULLIF(trim(p_data->>'login'), ''), login),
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