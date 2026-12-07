/*
  Publish blockers (security review):
  - game_rooms: brak UPDATE z przeglądarki — tylko edge game-action (service_role).
  - ad_views: brak INSERT/UPDATE z klienta — start_ad_view + proxy-award-points.
  - points_history / user_missions: brak INSERT/UPDATE z klienta.
*/

-- ─── game_rooms: tylko odczyt + tworzenie pokoju ─────────────────────────────
DROP POLICY IF EXISTS rooms_update ON public.game_rooms;

REVOKE UPDATE ON TABLE public.game_rooms FROM authenticated;

CREATE POLICY rooms_select_participants ON public.game_rooms
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR auth.uid() = created_by
    OR auth.uid()::text = player1_id
    OR auth.uid()::text = player2_id
    OR status = 'waiting'
  );

DROP POLICY IF EXISTS rooms_select ON public.game_rooms;

-- ─── ad_views ────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS ad_views_update ON public.ad_views;
DROP POLICY IF EXISTS ad_views_insert ON public.ad_views;

REVOKE INSERT, UPDATE ON TABLE public.ad_views FROM authenticated;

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
    RAISE EXCEPTION 'Rekordy oglądania reklamy zakłada wyłącznie start_ad_view().';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'Aktualizacja oglądania reklamy dozwolona tylko po stronie serwera.';
  END IF;

  RETURN NEW;
END;
$function$;

-- ─── points_history: tylko odczyt własnych wpisów ──────────────────────────
DROP POLICY IF EXISTS points_insert ON public.points_history;

REVOKE INSERT, UPDATE, DELETE ON TABLE public.points_history FROM authenticated;

-- ─── user_missions: odczyt + serwerowe odebranie nagrody ─────────────────────
ALTER TABLE public.user_missions
  ADD COLUMN IF NOT EXISTS completed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS claimed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS badge_awarded boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS completed_date timestamptz;

DROP POLICY IF EXISTS user_missions_insert ON public.user_missions;
DROP POLICY IF EXISTS user_missions_update ON public.user_missions;
DROP POLICY IF EXISTS user_missions_delete ON public.user_missions;

REVOKE INSERT, UPDATE, DELETE ON TABLE public.user_missions FROM authenticated;

CREATE OR REPLACE FUNCTION public.complete_mission_claim(p_mission_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_amount  numeric;
  v_req     numeric;
  v_row_id  uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  v_amount := public.claim_reward(
    'mission',
    NULL,
    'Mission claim',
    p_mission_id::text
  );

  SELECT requirement_value INTO v_req
    FROM public.missions WHERE id = p_mission_id;

  SELECT id INTO v_row_id
    FROM public.user_missions
   WHERE user_id = v_user_id AND mission_id = p_mission_id::text
   LIMIT 1;

  IF v_row_id IS NULL THEN
    INSERT INTO public.user_missions (
      user_id, mission_id, progress, completed, claimed, badge_awarded,
      completed_date, status, updated_date
    ) VALUES (
      v_user_id,
      p_mission_id::text,
      COALESCE(v_req, 0),
      true,
      true,
      true,
      now(),
      'completed',
      now()
    );
  ELSE
    UPDATE public.user_missions
       SET progress = COALESCE(v_req, progress),
           completed = true,
           claimed = true,
           badge_awarded = true,
           completed_date = now(),
           status = 'completed',
           updated_date = now()
     WHERE id = v_row_id AND user_id = v_user_id;
  END IF;

  RETURN v_amount;
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_mission_claim(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_mission_claim(uuid) TO authenticated;