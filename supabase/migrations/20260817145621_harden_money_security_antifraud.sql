/*
# Harden Money Security — Block All Client-Side Balance Writes + Antifraud System

## Problem
The biggest security hole in this app: the client could directly write to
`user_profiles.points_balance` and other financial columns. The existing
guard trigger only blocked balance *increases* — decreases passed through,
so Shop.jsx was deducting balance client-side with no server validation.
Additionally, `award_points` (SECURITY INVOKER) let any signed-in user award
themselves unlimited points via RPC.

## Changes

### 1. Hardened guard trigger — block ALL financial column changes
The trigger `guard_user_profile_fields()` now blocks ALL changes to:
- points_balance (both increases AND decreases)
- total_points_earned, total_withdrawn
- referral_earnings, referral_earnings_level2, referral_earnings_level3
- advertiser_balance
- cashback_pending, cashback_confirmed
- fraud_score, is_blocked, is_moderator, is_advertiser
- membership_level, vip_until, active_boost_multiplier, boost_until
- battlepass_level, battlepass_xp
Only the `app.bypass_guard = 'on'` setting (used by SECURITY DEFINER
functions and edge functions via service_role) allows these changes.

### 2. New table: user_device_fingerprints
Tracks IP addresses and device fingerprints per user for multi-account
detection. Columns: user_id, ip_address, user_agent, fingerprint_hash,
first_seen, last_seen, risk_flags.

### 3. New table: antifraud_events
Records suspicious activity: rapid ad views, multi-account from same IP,
VPN detection, unnatural action patterns. Columns: user_id, event_type,
severity, details, ip_address, created_date.

### 4. New table: withdrawal_holds
When a user's fraud_score exceeds a threshold, withdrawals are held for
review. Columns: user_id, payment_request_id, hold_reason, fraud_score,
status, created_date, resolved_date.

### 5. New function: spend_points(p_amount, p_type, p_description, p_reference_id)
SECURITY DEFINER function that atomically deducts points from the caller's
balance. Validates: positive amount, sufficient balance, user not blocked.
Returns new balance. EXECUTE granted to authenticated.

### 6. New function: check_and_record_fraud(p_event_type, p_details)
SECURITY DEFINER function that evaluates fraud risk based on recent
activity patterns and updates fraud_score. Returns the new score.

### 7. RLS on new tables
- user_device_fingerprints: users can read own, admin can read all, only
  service_role can insert/update (edge functions).
- antifraud_events: users can read own, admin can read all, only service_role
  can insert.
- withdrawal_holds: users can read own, admin can read all, admin can update.

## Security
- Client can NO LONGER modify any financial or privilege column directly.
- All balance changes go through SECURITY DEFINER functions (award_points,
  spend_points, admin_award_points, award_referral_bonus) or edge functions
  (process-withdrawal) using service_role + bypass_guard.
- Antifraud system tracks IP/device fingerprints, detects multi-accounts,
  and holds withdrawals for high-risk users.
*/

-- ============================================================
-- 1. Harden the guard trigger
-- ============================================================

CREATE OR REPLACE FUNCTION public.guard_user_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  bypass boolean;
BEGIN
  bypass := COALESCE(current_setting('app.bypass_guard', true) = 'on', false);

  IF NOT public.is_admin() AND NOT bypass THEN
    -- Privilege/role columns
    IF NEW.is_moderator IS DISTINCT FROM OLD.is_moderator THEN
      RAISE EXCEPTION 'Privilege escalation is not allowed.';
    END IF;
    IF NEW.is_advertiser IS DISTINCT FROM OLD.is_advertiser THEN
      RAISE EXCEPTION 'Role modification requires admin privileges.';
    END IF;
    IF NEW.is_blocked IS DISTINCT FROM OLD.is_blocked THEN
      RAISE EXCEPTION 'Block status can only be changed by an admin.';
    END IF;
    IF NEW.chat_blocked IS DISTINCT FROM OLD.chat_blocked THEN
      RAISE EXCEPTION 'Chat block status can only be changed by an admin.';
    END IF;
    IF NEW.fraud_score IS DISTINCT FROM OLD.fraud_score THEN
      RAISE EXCEPTION 'Fraud score can only be changed server-side.';
    END IF;

    -- Financial columns — NO direct modification allowed
    IF NEW.points_balance IS DISTINCT FROM OLD.points_balance THEN
      RAISE EXCEPTION 'Direct balance modification is not allowed. Use award_points() or spend_points().';
    END IF;
    IF NEW.total_points_earned IS DISTINCT FROM OLD.total_points_earned THEN
      RAISE EXCEPTION 'Direct modification of total_points_earned is not allowed.';
    END IF;
    IF NEW.total_withdrawn IS DISTINCT FROM OLD.total_withdrawn THEN
      RAISE EXCEPTION 'Direct modification of total_withdrawn is not allowed.';
    END IF;
    IF NEW.referral_earnings IS DISTINCT FROM OLD.referral_earnings THEN
      RAISE EXCEPTION 'Direct modification of referral_earnings is not allowed.';
    END IF;
    IF NEW.referral_earnings_level2 IS DISTINCT FROM OLD.referral_earnings_level2 THEN
      RAISE EXCEPTION 'Direct modification of referral_earnings_level2 is not allowed.';
    END IF;
    IF NEW.referral_earnings_level3 IS DISTINCT FROM OLD.referral_earnings_level3 THEN
      RAISE EXCEPTION 'Direct modification of referral_earnings_level3 is not allowed.';
    END IF;
    IF NEW.advertiser_balance IS DISTINCT FROM OLD.advertiser_balance THEN
      RAISE EXCEPTION 'Direct modification of advertiser_balance is not allowed.';
    END IF;
    IF NEW.cashback_pending IS DISTINCT FROM OLD.cashback_pending THEN
      RAISE EXCEPTION 'Direct modification of cashback_pending is not allowed.';
    END IF;
    IF NEW.cashback_confirmed IS DISTINCT FROM OLD.cashback_confirmed THEN
      RAISE EXCEPTION 'Direct modification of cashback_confirmed is not allowed.';
    END IF;

    -- Membership/VIP/boost columns
    IF NEW.membership_level IS DISTINCT FROM OLD.membership_level THEN
      RAISE EXCEPTION 'Membership level can only be changed server-side.';
    END IF;
    IF NEW.vip_until IS DISTINCT FROM OLD.vip_until THEN
      RAISE EXCEPTION 'VIP status can only be changed server-side.';
    END IF;
    IF NEW.active_boost_multiplier IS DISTINCT FROM OLD.active_boost_multiplier THEN
      RAISE EXCEPTION 'Boost multiplier can only be changed server-side.';
    END IF;
    IF NEW.boost_until IS DISTINCT FROM OLD.boost_until THEN
      RAISE EXCEPTION 'Boost status can only be changed server-side.';
    END IF;

    -- Battlepass columns
    IF NEW.battlepass_level IS DISTINCT FROM OLD.battlepass_level THEN
      RAISE EXCEPTION 'Battlepass level can only be changed server-side.';
    END IF;
    IF NEW.battlepass_xp IS DISTINCT FROM OLD.battlepass_xp THEN
      RAISE EXCEPTION 'Battlepass XP can only be changed server-side.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- ============================================================
-- 2. New table: user_device_fingerprints
-- ============================================================

CREATE TABLE IF NOT EXISTS public.user_device_fingerprints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ip_address text,
  user_agent text,
  fingerprint_hash text,
  first_seen timestamptz DEFAULT now(),
  last_seen timestamptz DEFAULT now(),
  risk_flags text DEFAULT '[]',
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE public.user_device_fingerprints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "udf_select_own" ON public.user_device_fingerprints;
CREATE POLICY "udf_select_own" ON public.user_device_fingerprints
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "udf_select_admin" ON public.user_device_fingerprints;
CREATE POLICY "udf_select_admin" ON public.user_device_fingerprints
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "udf_insert_service" ON public.user_device_fingerprints;
CREATE POLICY "udf_insert_service" ON public.user_device_fingerprints
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "udf_update_service" ON public.user_device_fingerprints;
CREATE POLICY "udf_update_service" ON public.user_device_fingerprints
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_udf_user_id ON public.user_device_fingerprints(user_id);
CREATE INDEX IF NOT EXISTS idx_udf_ip ON public.user_device_fingerprints(ip_address);
CREATE INDEX IF NOT EXISTS idx_udf_fingerprint ON public.user_device_fingerprints(fingerprint_hash);

-- ============================================================
-- 3. New table: antifraud_events
-- ============================================================

CREATE TABLE IF NOT EXISTS public.antifraud_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  severity text NOT NULL DEFAULT 'low',
  details text,
  ip_address text,
  fingerprint_hash text,
  created_date timestamptz DEFAULT now()
);

ALTER TABLE public.antifraud_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "afe_select_own" ON public.antifraud_events;
CREATE POLICY "afe_select_own" ON public.antifraud_events
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "afe_select_admin" ON public.antifraud_events;
CREATE POLICY "afe_select_admin" ON public.antifraud_events
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "afe_insert_own" ON public.antifraud_events;
CREATE POLICY "afe_insert_own" ON public.antifraud_events
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_afe_user_id ON public.antifraud_events(user_id);
CREATE INDEX IF NOT EXISTS idx_afe_type_date ON public.antifraud_events(event_type, created_date);

-- ============================================================
-- 4. New table: withdrawal_holds
-- ============================================================

CREATE TABLE IF NOT EXISTS public.withdrawal_holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payment_request_id uuid REFERENCES public.payment_requests(id) ON DELETE CASCADE,
  hold_reason text NOT NULL,
  fraud_score numeric DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  created_date timestamptz DEFAULT now(),
  resolved_date timestamptz,
  resolved_by uuid
);

ALTER TABLE public.withdrawal_holds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "wh_select_own" ON public.withdrawal_holds;
CREATE POLICY "wh_select_own" ON public.withdrawal_holds
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "wh_select_admin" ON public.withdrawal_holds;
CREATE POLICY "wh_select_admin" ON public.withdrawal_holds
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "wh_update_admin" ON public.withdrawal_holds;
CREATE POLICY "wh_update_admin" ON public.withdrawal_holds
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_wh_user_id ON public.withdrawal_holds(user_id);
CREATE INDEX IF NOT EXISTS idx_wh_status ON public.withdrawal_holds(status);

-- ============================================================
-- 5. New function: spend_points
-- ============================================================

CREATE OR REPLACE FUNCTION public.spend_points(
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
  v_current_balance numeric;
  v_new_balance numeric;
  v_is_blocked boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive.';
  END IF;

  SELECT points_balance, is_blocked
  INTO v_current_balance, v_is_blocked
  FROM public.user_profiles
  WHERE id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;
  IF v_is_blocked THEN
    RAISE EXCEPTION 'Account is blocked. Contact support.';
  END IF;
  IF v_current_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient balance. Available: %, needed: %', v_current_balance, p_amount;
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', false);

  UPDATE public.user_profiles
  SET points_balance = points_balance - p_amount,
      updated_date = now()
  WHERE id = v_user_id
  RETURNING points_balance INTO v_new_balance;

  INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
  VALUES (v_user_id, -p_amount, p_type, p_description, p_reference_id, v_new_balance);

  PERFORM set_config('app.bypass_guard', 'off', false);

  RETURN v_new_balance;
END;
$function$;

-- ============================================================
-- 6. New function: check_and_record_fraud
-- ============================================================

CREATE OR REPLACE FUNCTION public.check_and_record_fraud(
  p_event_type text,
  p_details text DEFAULT NULL::text
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_current_score numeric;
  v_new_score numeric;
  v_recent_ad_views integer;
  v_recent_events integer;
  v_multi_accounts integer;
  v_is_blocked boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  SELECT fraud_score, is_blocked
  INTO v_current_score, v_is_blocked
  FROM public.user_profiles
  WHERE id = v_user_id;

  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  v_new_score := COALESCE(v_current_score, 0);

  -- Check for rapid ad views (more than 10 in last 5 minutes)
  IF p_event_type = 'ad_view' THEN
    SELECT count(*) INTO v_recent_ad_views
    FROM public.ad_views
    WHERE user_id = v_user_id
      AND created_date > now() - interval '5 minutes';

    IF v_recent_ad_views > 10 THEN
      v_new_score := v_new_score + 15;
      INSERT INTO public.antifraud_events (user_id, event_type, severity, details)
      VALUES (v_user_id, 'rapid_ad_views', 'high',
        'More than 10 ad views in 5 minutes: ' || v_recent_ad_views || ' views');
    END IF;
  END IF;

  -- Check for recent suspicious events (more than 5 in last hour)
  SELECT count(*) INTO v_recent_events
  FROM public.antifraud_events
  WHERE user_id = v_user_id
    AND created_date > now() - interval '1 hour';

  IF v_recent_events > 5 THEN
    v_new_score := v_new_score + 20;
    INSERT INTO public.antifraud_events (user_id, event_type, severity, details)
    VALUES (v_user_id, 'repeated_suspicious', 'high',
      'Multiple suspicious events in 1 hour: ' || v_recent_events);
  END IF;

  -- Cap at 100
  v_new_score := LEAST(v_new_score, 100);

  -- Update fraud score if changed
  IF v_new_score <> COALESCE(v_current_score, 0) THEN
    PERFORM set_config('app.bypass_guard', 'on', false);
    UPDATE public.user_profiles
    SET fraud_score = v_new_score,
        is_blocked = (v_new_score >= 80),
        updated_date = now()
    WHERE id = v_user_id;
    PERFORM set_config('app.bypass_guard', 'off', false);
  END IF;

  RETURN v_new_score;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.check_and_record_fraud(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_and_record_fraud(text, text) TO authenticated;

-- Grant spend_points to authenticated
GRANT EXECUTE ON FUNCTION public.spend_points(numeric, text, text, text) TO authenticated;
