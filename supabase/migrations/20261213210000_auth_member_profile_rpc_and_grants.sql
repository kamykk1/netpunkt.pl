-- Logowanie padało, gdy RLS na user_profiles lub brak EXECUTE na is_admin()
-- blokował odczyt własnego profilu (AuthContext → auth.me() → wylogowany stan).

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

GRANT EXECUTE ON FUNCTION public.admin_update_user(uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.auth_referral_code()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT up.referral_code
  FROM public.user_profiles up
  WHERE up.id = auth.uid()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.auth_referral_code() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_referral_code() TO authenticated;

DROP POLICY IF EXISTS users_select_referral_tree ON public.user_profiles;
CREATE POLICY users_select_referral_tree ON public.user_profiles
  FOR SELECT TO authenticated
  USING (
    public.auth_referral_code() IS NOT NULL
    AND (
      referred_by = public.auth_referral_code()
      OR referred_by_level2 = public.auth_referral_code()
      OR referred_by_level3 = public.auth_referral_code()
    )
  );

CREATE OR REPLACE FUNCTION public.get_current_member_profile()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_row public.user_profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  SELECT au.email INTO v_email
  FROM auth.users au
  WHERE au.id = v_uid;

  SELECT * INTO v_row
  FROM public.user_profiles up
  WHERE up.id = v_uid;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'id', v_uid,
      'email', v_email,
      'is_moderator', false,
      'membership_level', 1,
      'points_balance', 0
    );
  END IF;

  RETURN jsonb_strip_nulls(
    to_jsonb(v_row)
    || jsonb_build_object('email', COALESCE(v_email, v_row.email))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_current_member_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_current_member_profile() TO authenticated;

COMMENT ON FUNCTION public.get_current_member_profile() IS
  'Profil zalogowanego użytkownika (poza RLS) — logowanie i panel admina.';