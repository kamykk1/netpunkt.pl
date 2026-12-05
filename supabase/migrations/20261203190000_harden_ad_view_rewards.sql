/*
  # Hardening nagród za oglądanie reklam

  - Śledzenie czasu rozpoczęcia oglądania po stronie serwera (view_started_at).
  - RPC start_ad_view() — jedyne poprawne rozpoczęcie widoku z poziomu sesji użytkownika.
  - Trigger blokujący ustawianie completed=true i points_earned z poziomu klienta.
*/

ALTER TABLE public.ad_views
  ADD COLUMN IF NOT EXISTS view_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS required_duration_sec integer;

CREATE OR REPLACE FUNCTION public.ad_views_block_client_completion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.completed IS TRUE THEN
      RAISE EXCEPTION 'Potwierdzenie obejrzenia reklamy wymaga walidacji po stronie serwera.';
    END IF;
    IF COALESCE(NEW.points_earned, 0) <> 0 THEN
      RAISE EXCEPTION 'Punkty za reklamę są przyznawane po stronie serwera.';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.completed IS TRUE AND COALESCE(OLD.completed, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'Potwierdzenie obejrzenia reklamy wymaga walidacji po stronie serwera.';
    END IF;
    IF COALESCE(NEW.points_earned, 0) <> COALESCE(OLD.points_earned, 0)
       AND COALESCE(NEW.points_earned, 0) <> 0 THEN
      RAISE EXCEPTION 'Punkty za reklamę są przyznawane po stronie serwera.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS ad_views_block_client_completion_trg ON public.ad_views;
CREATE TRIGGER ad_views_block_client_completion_trg
  BEFORE INSERT OR UPDATE ON public.ad_views
  FOR EACH ROW
  EXECUTE FUNCTION public.ad_views_block_client_completion();

CREATE OR REPLACE FUNCTION public.start_ad_view(p_ad_id text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_ad public.advertisements%ROWTYPE;
  v_view_id uuid;
  v_duration integer;
  v_recent_completed integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Brak uwierzytelnienia.';
  END IF;
  IF p_ad_id IS NULL OR btrim(p_ad_id) = '' THEN
    RAISE EXCEPTION 'Identyfikator reklamy jest wymagany.';
  END IF;

  SELECT * INTO v_ad FROM public.advertisements WHERE id::text = p_ad_id;
  IF v_ad.id IS NULL THEN
    RAISE EXCEPTION 'Nie znaleziono reklamy.';
  END IF;
  IF COALESCE(v_ad.status, '') <> 'active' THEN
    RAISE EXCEPTION 'Reklama nie jest aktywna.';
  END IF;

  SELECT count(*)::integer INTO v_recent_completed
    FROM public.ad_views
   WHERE user_id = v_user_id
     AND ad_id = p_ad_id
     AND completed IS TRUE
     AND created_date > (now() - interval '24 hours');

  IF v_recent_completed > 0 THEN
    RAISE EXCEPTION 'Ta reklama została już obejrzana w ostatnich 24 godzinach.';
  END IF;

  v_duration := GREATEST(COALESCE(v_ad.view_duration, 30), 5);

  SELECT id INTO v_view_id
    FROM public.ad_views
   WHERE user_id = v_user_id
     AND ad_id = p_ad_id
     AND completed IS NOT TRUE
     AND view_started_at IS NOT NULL
     AND view_started_at > (now() - make_interval(secs => v_duration + 300))
   ORDER BY view_started_at DESC
   LIMIT 1;

  IF v_view_id IS NOT NULL THEN
    RETURN v_view_id;
  END IF;

  INSERT INTO public.ad_views (
    user_id,
    ad_id,
    completed,
    points_earned,
    view_duration,
    view_started_at,
    required_duration_sec,
    created_by
  ) VALUES (
    v_user_id,
    p_ad_id,
    false,
    0,
    0,
    now(),
    v_duration,
    v_user_id
  )
  RETURNING id INTO v_view_id;

  RETURN v_view_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.start_ad_view(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_ad_view(text) TO authenticated;

INSERT INTO public.reward_limits (source, max_per_claim, max_per_day, once_per_reference)
VALUES ('ad_view', 5000, 25000, true)
ON CONFLICT (source) DO NOTHING;