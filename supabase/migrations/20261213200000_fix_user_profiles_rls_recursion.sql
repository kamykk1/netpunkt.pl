-- Polityka users_select_referral_tree odwoływała się do user_profiles w podzapytaniu,
-- co przy RLS powodowało rekursję i błąd odczytu własnego profilu (panel admina: Brak dostępu).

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

COMMENT ON FUNCTION public.auth_referral_code() IS
  'Kod polecający zalogowanego użytkownika — do polityk RLS bez rekursji.';

DROP POLICY IF EXISTS users_select_referral_tree ON public.user_profiles;
CREATE POLICY users_select_referral_tree ON public.user_profiles
  FOR SELECT TO authenticated
  USING (
    referral_code IS NOT NULL
    AND public.auth_referral_code() IS NOT NULL
    AND (
      referred_by = public.auth_referral_code()
      OR referred_by_level2 = public.auth_referral_code()
      OR referred_by_level3 = public.auth_referral_code()
    )
  );

COMMENT ON POLICY users_select_referral_tree ON public.user_profiles IS
  'Użytkownik widzi poleconych (poziomy 1–3) po referral_code — bez rekursji RLS.';