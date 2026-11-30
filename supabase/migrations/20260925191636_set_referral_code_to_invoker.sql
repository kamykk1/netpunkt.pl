/*
  # Convert set_referral_code trigger to SECURITY INVOKER
  This is a BEFORE INSERT trigger that generates a random referral code.
  It doesn't need elevated privileges — the inserting user's permissions suffice.
*/
CREATE OR REPLACE FUNCTION public.set_referral_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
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
