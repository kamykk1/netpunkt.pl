-- Tylko admin (JWT) lub wywołanie bez sesji (cron / watcher na VPS) może wygaszać wiszące wdrożenia.

CREATE OR REPLACE FUNCTION public.expire_stale_deployment_requests(p_max_hours int DEFAULT 3)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_n int;
  v_uid uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NOT NULL AND NOT public.user_is_admin_by_id(v_uid) THEN
    RAISE EXCEPTION 'Brak uprawnień do wygaszania wdrożeń' USING ERRCODE = '42501';
  END IF;

  UPDATE public.deployment_requests
  SET
    status = 'failed',
    finished_at = COALESCE(finished_at, now()),
    log_excerpt = COALESCE(NULLIF(trim(log_excerpt), ''), 'Przekroczono czas oczekiwania (status running/pending).')
  WHERE status IN ('pending', 'running')
    AND COALESCE(started_at, created_date) < (now() - make_interval(hours => GREATEST(1, LEAST(p_max_hours, 24))));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_stale_deployment_requests(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.expire_stale_deployment_requests(int) TO authenticated, service_role;