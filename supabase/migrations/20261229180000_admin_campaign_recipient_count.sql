-- Panel admin: liczba odbiorców kampanii przed wysyłką (bez ujawniania e-maili).

CREATE OR REPLACE FUNCTION public.admin_count_campaign_recipients(p_campaign_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cnt integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;
  IF p_campaign_id IS NULL THEN
    RAISE EXCEPTION 'Brak identyfikatora kampanii';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.email_campaigns WHERE id = p_campaign_id) THEN
    RAISE EXCEPTION 'Kampania nie istnieje';
  END IF;
  SELECT count(*)::int INTO v_cnt FROM public.get_campaign_recipients(p_campaign_id);
  RETURN COALESCE(v_cnt, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_count_campaign_recipients(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_count_campaign_recipients(uuid) TO authenticated;