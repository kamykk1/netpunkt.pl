-- Kolejka wdrożeń: wygasanie w minutach + reset z panelu admina (wiszące „w toku”).
-- PostgreSQL nie pozwala zmienić nazwy argumentu przez CREATE OR REPLACE — najpierw DROP.

DROP FUNCTION IF EXISTS public.expire_stale_deployment_requests(integer);

CREATE OR REPLACE FUNCTION public.expire_stale_deployment_requests(p_max_minutes int DEFAULT 180)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_n int;
  v_uid uuid;
  v_mins int;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NOT NULL AND NOT public.user_is_admin_by_id(v_uid) THEN
    RAISE EXCEPTION 'Brak uprawnień do wygaszania wdrożeń' USING ERRCODE = '42501';
  END IF;

  v_mins := GREATEST(5, LEAST(COALESCE(p_max_minutes, 180), 24 * 60));

  UPDATE public.deployment_requests
  SET
    status = 'failed',
    finished_at = COALESCE(finished_at, now()),
    log_excerpt = COALESCE(
      NULLIF(trim(log_excerpt), ''),
      'Przekroczono czas oczekiwania (status pending/running).'
    )
  WHERE status IN ('pending', 'running')
    AND COALESCE(started_at, created_date) < (now() - make_interval(mins => v_mins));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_stale_deployment_requests(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.expire_stale_deployment_requests(int) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.request_app_deployment()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
  v_running int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  PERFORM public.expire_stale_deployment_requests(45);

  SELECT count(*)::int INTO v_running
    FROM public.deployment_requests
    WHERE status IN ('pending', 'running');

  IF v_running > 0 THEN
    RAISE EXCEPTION 'Aktualizacja jest już w kolejce lub w toku';
  END IF;

  INSERT INTO public.deployment_requests (requested_by, status)
  VALUES (auth.uid(), 'pending')
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_reset_deployment_queue()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_n int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  UPDATE public.deployment_requests
  SET
    status = 'failed',
    finished_at = now(),
    log_excerpt = COALESCE(
      NULLIF(trim(log_excerpt), ''),
      'Zresetowano wiszące żądanie z panelu administratora.'
    )
  WHERE status IN ('pending', 'running');
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reset_deployment_queue() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_deployment_queue() TO authenticated;