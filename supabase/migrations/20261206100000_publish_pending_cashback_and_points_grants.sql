/*
  Publikacja oczekujących sklepów cashback + potwierdzenie grantów spend_points.
*/

CREATE OR REPLACE FUNCTION public.admin_publish_pending_cashback_stores()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;
  UPDATE public.cashback_stores
    SET is_approved = true,
        is_active = true,
        updated_at = now()
    WHERE is_approved = false;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_publish_pending_cashback_stores() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_publish_pending_cashback_stores() TO authenticated;

GRANT EXECUTE ON FUNCTION public.spend_points(numeric, text, text, text) TO authenticated;