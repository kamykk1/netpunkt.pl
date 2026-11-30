/*
  # F5 — referral codes must be unique and server-generated

  1. Normalises existing codes to upper case and resolves duplicates.
  2. Generates the code server-side in a BEFORE INSERT trigger, so a
     client-supplied value is ignored.
  3. Adds a unique index on the canonical (upper case) form.
  4. The guard trigger (next migration) rejects later changes to the code and
     to the referred_by chain.
*/

-- 1. Canonicalise to upper case.
DO $$
BEGIN
  PERFORM set_config('app.bypass_guard', 'on', true);
  UPDATE public.user_profiles
     SET referral_code = upper(btrim(referral_code))
   WHERE referral_code IS NOT NULL
     AND referral_code <> upper(btrim(referral_code));
END $$;

-- 2. Resolve duplicates by appending a random suffix to all but the oldest row.
DO $$
DECLARE
  r record;
BEGIN
  PERFORM set_config('app.bypass_guard', 'on', true);
  FOR r IN
    SELECT id FROM (
      SELECT id,
             row_number() OVER (PARTITION BY upper(referral_code) ORDER BY created_date NULLS LAST, id) AS rn
        FROM public.user_profiles
       WHERE referral_code IS NOT NULL AND referral_code <> ''
    ) x WHERE rn > 1
  LOOP
    UPDATE public.user_profiles
       SET referral_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
     WHERE id = r.id;
  END LOOP;
END $$;

-- 3. Server-side generation on insert.
CREATE OR REPLACE FUNCTION public.set_referral_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_code text;
  v_tries integer := 0;
BEGIN
  LOOP
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.user_profiles WHERE upper(referral_code) = v_code
    );
    v_tries := v_tries + 1;
    IF v_tries > 10 THEN
      v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
      EXIT;
    END IF;
  END LOOP;

  NEW.referral_code := v_code;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS set_referral_code_on_insert ON public.user_profiles;
CREATE TRIGGER set_referral_code_on_insert
  BEFORE INSERT ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_referral_code();

-- 4. Backfill any missing codes.
DO $$
DECLARE
  r record;
  v_code text;
BEGIN
  PERFORM set_config('app.bypass_guard', 'on', true);
  FOR r IN SELECT id FROM public.user_profiles WHERE referral_code IS NULL OR referral_code = '' LOOP
    LOOP
      v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.user_profiles WHERE upper(referral_code) = v_code);
    END LOOP;
    UPDATE public.user_profiles SET referral_code = v_code WHERE id = r.id;
  END LOOP;
END $$;

-- 5. Enforce a canonical, unique form.
CREATE UNIQUE INDEX IF NOT EXISTS user_profiles_referral_code_unique
  ON public.user_profiles (upper(referral_code))
  WHERE referral_code IS NOT NULL AND referral_code <> '';
