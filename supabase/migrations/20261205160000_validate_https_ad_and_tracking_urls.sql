/*
  Blokada niebezpiecznych adresów URL w reklamach i linkach partnerskich (tylko http/https).
*/

CREATE OR REPLACE FUNCTION public.is_safe_http_url(p_url text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(p_url, '') = ''
    OR (
      p_url ~* '^https?://'
      AND p_url !~* '^(javascript|data|vbscript|file|blob):'
    );
$$;

CREATE OR REPLACE FUNCTION public.guard_safe_http_url()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF TG_TABLE_NAME = 'advertisements' THEN
    IF NOT public.is_safe_http_url(NEW.url) THEN
      RAISE EXCEPTION 'Ad URL must be empty or start with http:// or https://';
    END IF;
  ELSIF TG_TABLE_NAME = 'partner_programs' THEN
    IF NOT public.is_safe_http_url(NEW.tracking_url) THEN
      RAISE EXCEPTION 'Tracking URL must be empty or start with http:// or https://';
    END IF;
    IF NOT public.is_safe_http_url(NEW.api_url) THEN
      RAISE EXCEPTION 'API URL must be empty or start with http:// or https://';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS advertisements_safe_url_trg ON public.advertisements;
CREATE TRIGGER advertisements_safe_url_trg
  BEFORE INSERT OR UPDATE OF url ON public.advertisements
  FOR EACH ROW EXECUTE FUNCTION public.guard_safe_http_url();

DROP TRIGGER IF EXISTS partner_programs_safe_url_trg ON public.partner_programs;
CREATE TRIGGER partner_programs_safe_url_trg
  BEFORE INSERT OR UPDATE OF tracking_url, api_url ON public.partner_programs
  FOR EACH ROW EXECUTE FUNCTION public.guard_safe_http_url();