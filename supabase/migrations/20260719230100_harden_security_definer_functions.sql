/*
# Harden SECURITY DEFINER functions — revoke direct EXECUTE from authenticated/anon

## Problem
Four SECURITY DEFINER functions were callable by the `authenticated` role via
POST /rest/v1/rpc/<name>, allowing signed-in users to invoke privileged
functions directly. Supabase security advisory flagged all four.

## Changes

### 1. public.award_points → SECURITY INVOKER
Switched from SECURITY DEFINER to SECURITY INVOKER. This function only updates
the caller's own user_profiles row (WHERE id = auth.uid()) and inserts into
points_history (user_id = auth.uid()). Both operations are allowed by existing
RLS policies (users_update_own, points_insert), so INVOKER is safe and the
frontend can continue calling it directly. EXECUTE stays granted to authenticated.

### 2. public.award_referral_bonus → REVOKE EXECUTE from authenticated/anon/PUBLIC
This function updates the REFERRER's row (a different user), so SECURITY
DEFINER is intentional and required. Revoked direct EXECUTE so the frontend
cannot call it. An edge function (service_role) now proxies the call.

### 3. public.admin_award_points → REVOKE EXECUTE + remove is_admin() guard
Dropped and recreated with a new p_admin_id parameter (used in reference_id
instead of auth.uid(), which is null under service_role). Removed the internal
is_admin() check — the edge function now verifies moderator status before
calling. Revoked EXECUTE from authenticated/anon/PUBLIC.

### 4. public.generate_random_login → REVOKE EXECUTE + remove is_admin() guard
Removed the internal is_admin() check — the edge function verifies moderator
status. Revoked EXECUTE from authenticated/anon/PUBLIC.

## Security
- award_points: SECURITY INVOKER (RLS-enforced self-access only)
- award_referral_bonus / admin_award_points / generate_random_login:
  EXECUTE revoked from PUBLIC, anon, authenticated. Only service_role
  (via edge functions) can call them. Edge functions enforce auth/admin checks.
*/

-- 1. award_points → SECURITY INVOKER (same body, same permissions)
CREATE OR REPLACE FUNCTION public.award_points(p_amount numeric, p_type text DEFAULT NULL::text, p_description text DEFAULT NULL::text, p_reference_id text DEFAULT NULL::text)
RETURNS numeric
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_user_id uuid := auth.uid();
v_new_balance numeric;
v_new_total numeric;
BEGIN
IF v_user_id IS NULL THEN
RAISE EXCEPTION 'Not authenticated.';
END IF;
IF p_amount <= 0 THEN
RAISE EXCEPTION 'Amount must be positive.';
END IF;

PERFORM set_config('app.bypass_guard', 'on', false);

UPDATE public.user_profiles
SET points_balance = points_balance + p_amount,
total_points_earned = total_points_earned + p_amount,
updated_date = now()
WHERE id = v_user_id
RETURNING points_balance, total_points_earned INTO v_new_balance, v_new_total;

IF NOT FOUND THEN
RAISE EXCEPTION 'User profile not found.';
END IF;

INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
VALUES (v_user_id, p_amount, p_type, p_description, p_reference_id, v_new_balance);

PERFORM set_config('app.bypass_guard', 'off', false);

RETURN v_new_balance;
END;
$function$;

-- 2. award_referral_bonus → revoke EXECUTE (keep SECURITY DEFINER, same body)
CREATE OR REPLACE FUNCTION public.award_referral_bonus(p_referred_user_id uuid, p_amount numeric, p_ad_view_id text DEFAULT NULL::text)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_referrer_id text;
v_new_balance numeric;
BEGIN
IF p_amount <= 0 THEN
RAISE EXCEPTION 'Bonus amount must be positive.';
END IF;

SELECT referred_by INTO v_referrer_id
FROM public.user_profiles
WHERE id = p_referred_user_id;

IF v_referrer_id IS NULL THEN
RETURN 0;
END IF;

PERFORM set_config('app.bypass_guard', 'on', false);

UPDATE public.user_profiles
SET points_balance = points_balance + p_amount,
total_points_earned = total_points_earned + p_amount,
referral_earnings = referral_earnings + p_amount,
updated_date = now()
WHERE id = v_referrer_id::uuid
RETURNING points_balance INTO v_new_balance;

IF NOT FOUND THEN
PERFORM set_config('app.bypass_guard', 'off', false);
RETURN 0;
END IF;

INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
VALUES (v_referrer_id::uuid, p_amount, 'referral_bonus',
'Bonus za polecenie', p_ad_view_id);

INSERT INTO public.referral_bonuses (referrer_id, referrer_email, referred_user_id, referred_user_email, ad_view_id, bonus_amount)
SELECT v_referrer_id::uuid, u.email, p_referred_user_id, ru.email, p_ad_view_id, p_amount
FROM public.user_profiles u
JOIN public.user_profiles ru ON ru.id = p_referred_user_id
WHERE u.id = v_referrer_id::uuid;

PERFORM set_config('app.bypass_guard', 'off', false);

RETURN v_new_balance;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.award_referral_bonus(uuid, numeric, text) FROM PUBLIC, authenticated, anon;

-- 3. admin_award_points → drop + recreate with p_admin_id, revoke EXECUTE
DROP FUNCTION IF EXISTS public.admin_award_points(uuid, numeric, text);

CREATE FUNCTION public.admin_award_points(p_user_id uuid, p_amount numeric, p_reason text DEFAULT NULL::text, p_admin_id uuid DEFAULT NULL::uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_new_balance numeric;
BEGIN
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
'admin_' || COALESCE(p_admin_id::text, 'unknown'), v_new_balance);

PERFORM set_config('app.bypass_guard', 'off', false);

RETURN v_new_balance;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.admin_award_points(uuid, numeric, text, uuid) FROM PUBLIC, authenticated, anon;

-- 4. generate_random_login → remove is_admin() guard, revoke EXECUTE
CREATE OR REPLACE FUNCTION public.generate_random_login(p_count integer DEFAULT 5)
RETURNS TABLE(login text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
IF p_count < 1 OR p_count > 100 THEN
RAISE EXCEPTION 'Liczba musi być między 1 a 100.';
END IF;

RETURN QUERY
WITH adjectives AS (
SELECT * FROM (VALUES
('Szczesliwy'), ('Mistrz'), ('Pro'), ('Gryzak'), ('Bystry'),
('Zwyciezky'), ('Lider'), ('Wygrany'), ('Cool'), ('Topowy'),
('Ekskluzywny'), ('Mocny'), ('Szybki'), ('Epicki'), ('Legendarny')
) AS t(adj)
),
nouns AS (
SELECT * FROM (VALUES
('Gracz'), ('Tygrys'), ('Orzel'), ('Lis'), ('Wilk'),
('Smok'), ('Lew'), ('Reks'), ('Borsuk'), ('Jastrzab'),
('Krol'), ('Boss'), ('Master'), ('Ninja'), ('Samuraj')
) AS t(noun)
),
combos AS (
SELECT lower(a.adj || '_' || n.noun || lpad((random()*999)::int::text, 3, '0')) AS login
FROM adjectives a CROSS JOIN nouns n
ORDER BY random()
LIMIT p_count
)
SELECT c.login FROM combos c
WHERE NOT EXISTS (
SELECT 1 FROM auth.users au WHERE split_part(au.email, '@', 1) = c.login
);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.generate_random_login(integer) FROM PUBLIC, authenticated, anon;
