/*
# Security Hardening: Search Path, RLS Policies, and EXECUTE Privileges

## Summary
Fixes all security scanner findings:

1. **Function search_path mutable** — Both `is_admin()` and `guard_user_profile_fields()` lacked
   a fixed `SET search_path`. Recreated with `SET search_path = public, pg_temp` to prevent
   search_path injection attacks where a malicious schema could shadow `public.user_profiles`.

2. **RLS policies with always-true conditions** — Four policies had `WITH CHECK (true)` or
   `USING (true)` that granted unrestricted write access to all authenticated users:
   - `ad_reports.ad_reports_insert` — changed to require `auth.uid() = user_id`
   - `game_reports.game_reports_insert` — changed to require `auth.uid() = reporter_id`
   - `game_banners.banners_insert` — changed to admin-only
   - `game_banners.banners_update` — changed to admin-only
   - `game_banners.banners_delete` — changed to admin-only

3. **SECURITY DEFINER functions callable by anon/authenticated** — Both functions are
   internal trigger/helper functions that should never be called directly via the REST API.
   EXECUTE privilege revoked from `anon` and `authenticated` for both functions.

## Security Changes
- `is_admin()`: fixed search_path, revoked EXECUTE from anon and authenticated
- `guard_user_profile_fields()`: fixed search_path, revoked EXECUTE from anon and authenticated
- `ad_reports`: INSERT now requires caller owns the row (auth.uid() = user_id)
- `game_reports`: INSERT now requires caller is the reporter (auth.uid() = reporter_id)
- `game_banners`: INSERT/UPDATE/DELETE now admin-only via is_admin()
*/

-- ── 1. Recreate is_admin() with fixed search_path ──────────────────────────
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT is_moderator FROM public.user_profiles WHERE id = auth.uid()),
    false
  );
$$;

-- Revoke direct invocation from non-privileged roles
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon, authenticated;

-- ── 2. Recreate guard_user_profile_fields() with fixed search_path ──────────
CREATE OR REPLACE FUNCTION public.guard_user_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF NEW.is_moderator IS DISTINCT FROM OLD.is_moderator THEN
      RAISE EXCEPTION 'Privilege escalation is not allowed.';
    END IF;
    IF NEW.is_advertiser IS DISTINCT FROM OLD.is_advertiser THEN
      RAISE EXCEPTION 'Role modification requires admin privileges.';
    END IF;
    IF NEW.points_balance > OLD.points_balance THEN
      RAISE EXCEPTION 'Direct balance increase is not allowed. Use authorized operations.';
    END IF;
    IF NEW.total_points_earned IS DISTINCT FROM OLD.total_points_earned THEN
      RAISE EXCEPTION 'Direct modification of total_points_earned is not allowed.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Trigger functions are only called by the trigger mechanism, never via RPC
REVOKE EXECUTE ON FUNCTION public.guard_user_profile_fields() FROM anon, authenticated;

-- ── 3. Fix ad_reports INSERT policy (was WITH CHECK (true)) ─────────────────
DROP POLICY IF EXISTS "ad_reports_insert" ON public.ad_reports;
CREATE POLICY "ad_reports_insert" ON public.ad_reports
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- ── 4. Fix game_reports INSERT policy (was WITH CHECK (true)) ───────────────
DROP POLICY IF EXISTS "game_reports_insert" ON public.game_reports;
CREATE POLICY "game_reports_insert" ON public.game_reports
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reporter_id);

-- ── 5. Fix game_banners policies (were always true for authenticated) ────────
DROP POLICY IF EXISTS "banners_insert" ON public.game_banners;
DROP POLICY IF EXISTS "banners_update" ON public.game_banners;
DROP POLICY IF EXISTS "banners_delete" ON public.game_banners;

CREATE POLICY "banners_insert" ON public.game_banners
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "banners_update" ON public.game_banners
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "banners_delete" ON public.game_banners
  FOR DELETE TO authenticated
  USING (public.is_admin());
