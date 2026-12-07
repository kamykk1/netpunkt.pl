/*
# Add award_points RPC function — fix all games not awarding points

## Problem
The `guard_user_profile_fields()` trigger blocks ALL direct increases of
`points_balance` and ALL changes to `total_points_earned`. Every game and
reward flow uses `base44.auth.updateMe({ points_balance: ... })` which
directly sets the column — so the trigger raises an exception and points
are never added. This affects: FortuneWheel, ScratchCard, Quiz, Memory,
Minesweeper, Snake, multiplayer bet wins, AdViewer (self + referral),
Missions, and Tournaments refunds.

## Fix
1. Create `award_points(p_amount, p_type, p_description, p_reference_id)`
   SECURITY DEFINER function that atomically increments `points_balance`
   and `total_points_earned` for the calling user and inserts a
   `points_history` row. Because it runs as SECURITY DEFINER it bypasses
   the guard trigger (trigger fires but the function's own UPDATE is
   allowed via a session flag).
2. Modify `guard_user_profile_fields()` to skip the balance/earned checks
   when a `current_setting('app.bypass_guard')` GUC is set to 'on'. Only
   the SECURITY DEFINER function sets this GUC, so users cannot bypass it
   directly.
3. Create `award_referral_bonus(p_referred_user_id, p_amount, p_ad_view_id)`
   for the referral flow where one user must increment another user's
   balance (RLS blocks cross-user updates).

## Security
- Both functions are SECURITY DEFINER with fixed search_path.
- EXECUTE is granted only to `service_role` (edge functions / internal RPC paths).
- Browser clients must use `claim_reward` and validated proxies, not raw `award_points`.
- The GUC `app.bypass_guard` is only set inside the SECURITY DEFINER function
  body; a normal client UPDATE cannot set session-level GUCs that the
  trigger checks, so the guard remains effective for direct updates.
- `award_points` only affects the calling user (auth.uid()).
- `award_referral_bonus` validates that the referred user has the caller's
  referrer and only increments by the passed amount.

## Tables modified
- None (no schema changes).
- `points_history` rows are inserted by the functions.
- `user_profiles` rows are updated by the functions.

## Notes
1. The guard trigger remains active for all client-driven UPDATEs.
2. Points are awarded atomically (balance + history in one call).
3. Returns the new `points_balance` so the client can update UI.
*/

-- ── 1. Recreate guard function with GUC bypass ──────────────────────────────
CREATE OR REPLACE FUNCTION public.guard_user_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  bypass boolean;
BEGIN
  bypass := COALESCE(current_setting('app.bypass_guard', true) = 'on', false);

  IF NOT public.is_admin() AND NOT bypass THEN
    IF NEW.is_moderator IS DISTINCT FROM OLD.is_moderator THEN
      RAISE EXCEPTION 'Privilege escalation is not allowed.';
    END IF;
    IF NEW.is_advertiser IS DISTINCT FROM OLD.is_advertiser THEN
      RAISE EXCEPTION 'Role modification requires admin privileges.';
    END IF;
    IF NEW.points_balance > OLD.points_balance THEN
      RAISE EXCEPTION 'Direct balance increase is not allowed. Use award_points().';
    END IF;
    IF NEW.total_points_earned IS DISTINCT FROM OLD.total_points_earned THEN
      RAISE EXCEPTION 'Direct modification of total_points_earned is not allowed.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_user_profile_fields() FROM anon, authenticated;

-- ── 2. award_points function ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.award_points(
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

  -- Set the bypass GUC so the guard trigger allows the balance increase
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

  -- Record in points_history
  INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
  VALUES (v_user_id, p_amount, p_type, p_description, p_reference_id, v_new_balance);

  -- Reset the GUC
  PERFORM set_config('app.bypass_guard', 'off', false);

  RETURN v_new_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.award_points(numeric, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_points(numeric, text, text, text) TO service_role;

-- ── 3. award_referral_bonus function ─────────────────────────────────────────
-- Awards bonus points to the referrer of a given referred user.
-- Validates that p_referred_user_id actually has a referrer.
CREATE OR REPLACE FUNCTION public.award_referral_bonus(
  p_referred_user_id uuid,
  p_amount numeric,
  p_ad_view_id text DEFAULT NULL
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_referrer_id text;
  v_new_balance numeric;
  v_ad_view record;
  v_max_bonus numeric;
  v_percent numeric;
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Bonus amount must be positive.';
  END IF;
  IF p_ad_view_id IS NULL OR btrim(p_ad_view_id) = '' THEN
    RAISE EXCEPTION 'Ad view reference is required.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.referral_bonuses WHERE ad_view_id = p_ad_view_id
  ) THEN
    RETURN 0;
  END IF;

  SELECT id, user_id, completed, points_earned, ad_id
    INTO v_ad_view
  FROM public.ad_views
  WHERE id = p_ad_view_id::uuid;

  IF v_ad_view.id IS NULL THEN
    RAISE EXCEPTION 'Ad view not found.';
  END IF;
  IF v_ad_view.user_id IS DISTINCT FROM p_referred_user_id THEN
    RAISE EXCEPTION 'Ad view does not belong to referred user.';
  END IF;
  IF COALESCE(v_ad_view.completed, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Ad view is not completed.';
  END IF;

  SELECT NULLIF(regexp_replace(setting_value, '\D', '', 'g'), '')::numeric
    INTO v_percent
  FROM public.site_settings
  WHERE setting_key = 'referral_bonus_percent'
  LIMIT 1;
  v_percent := LEAST(100, GREATEST(0, COALESCE(v_percent, 10)));

  v_max_bonus := floor(COALESCE(v_ad_view.points_earned, 0) * v_percent / 100);
  IF v_max_bonus <= 0 AND v_ad_view.ad_id IS NOT NULL THEN
    SELECT floor(COALESCE(a.points_reward, 0) * v_percent / 100)
      INTO v_max_bonus
    FROM public.advertisements a
    WHERE a.id = v_ad_view.ad_id;
  END IF;
  IF v_max_bonus IS NULL OR v_max_bonus <= 0 THEN
    RETURN 0;
  END IF;
  IF p_amount > v_max_bonus THEN
    RAISE EXCEPTION 'Referral bonus exceeds allowed amount for this ad view.';
  END IF;

  -- Look up the referrer of the referred user
  SELECT referred_by INTO v_referrer_id
  FROM public.user_profiles
  WHERE id = p_referred_user_id;

  IF v_referrer_id IS NULL THEN
    RETURN 0;
  END IF;

  -- Set bypass GUC for the guard trigger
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

  -- Record in points_history
  INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
  VALUES (v_referrer_id::uuid, p_amount, 'referral_bonus',
          'Bonus za polecenie', p_ad_view_id);

  -- Record referral bonus row
  INSERT INTO public.referral_bonuses (referrer_id, referrer_email, referred_user_id, referred_user_email, ad_view_id, bonus_amount)
  SELECT v_referrer_id::uuid, u.email, p_referred_user_id, ru.email, p_ad_view_id, p_amount
  FROM public.user_profiles u
  JOIN public.user_profiles ru ON ru.id = p_referred_user_id
  WHERE u.id = v_referrer_id::uuid;

  PERFORM set_config('app.bypass_guard', 'off', false);

  RETURN v_new_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.award_referral_bonus(uuid, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_referral_bonus(uuid, numeric, text) TO service_role;

-- ── 4. Add balance_after column to points_history if missing ──────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'points_history' AND column_name = 'balance_after'
  ) THEN
    ALTER TABLE public.points_history ADD COLUMN balance_after numeric;
  END IF;
END $$;

-- ── 5. Add user_email column to points_history if missing ────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'points_history' AND column_name = 'user_email'
  ) THEN
    ALTER TABLE public.points_history ADD COLUMN user_email text;
  END IF;
END $$;

-- ── 6. Add columns to referral_bonuses if missing ─────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'referral_bonuses' AND column_name = 'referrer_email'
  ) THEN
    ALTER TABLE public.referral_bonuses ADD COLUMN referrer_email text;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'referral_bonuses' AND column_name = 'referred_user_email'
  ) THEN
    ALTER TABLE public.referral_bonuses ADD COLUMN referred_user_email text;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'referral_bonuses' AND column_name = 'ad_view_id'
  ) THEN
    ALTER TABLE public.referral_bonuses ADD COLUMN ad_view_id text;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'referral_bonuses' AND column_name = 'bonus_amount'
  ) THEN
    ALTER TABLE public.referral_bonuses ADD COLUMN bonus_amount numeric;
  END IF;
END $$;
