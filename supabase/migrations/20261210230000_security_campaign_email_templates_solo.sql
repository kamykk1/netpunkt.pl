-- Bezpieczeństwo: szablony e-mail tylko admin, kampanie bez inviteUserByEmail, memory/saper przez sesje.

-- ─── email_templates: SELECT tylko moderator ───────────────────────────────

DROP POLICY IF EXISTS "select_email_templates" ON public.email_templates;
DROP POLICY IF EXISTS "et_select" ON public.email_templates;
CREATE POLICY "et_select" ON public.email_templates
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- ─── Kolejka kampanii (wysyłka z VPS / Resend, nie inviteUserByEmail) ───────

CREATE TABLE IF NOT EXISTS public.email_campaign_outbox (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id   uuid REFERENCES public.email_campaigns(id) ON DELETE CASCADE,
  user_id       uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  recipient     text NOT NULL,
  subject       text NOT NULL,
  html_body     text NOT NULL,
  status        text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  error_message text,
  sent_at       timestamptz,
  created_date  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_campaign_outbox_pending_idx
  ON public.email_campaign_outbox (status, created_date)
  WHERE status = 'pending';

ALTER TABLE public.email_campaign_outbox ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS email_campaign_outbox_deny ON public.email_campaign_outbox;
CREATE POLICY email_campaign_outbox_deny ON public.email_campaign_outbox
  FOR ALL TO anon, authenticated
  USING (false);

REVOKE ALL ON public.email_campaign_outbox FROM anon, authenticated;
GRANT ALL ON public.email_campaign_outbox TO service_role;

-- ─── Memory / Minesweeper: sesje serwerowe ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.start_memory_session()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_session_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.points_history
    WHERE user_id = v_user AND type = 'memory'
      AND created_date > now() - interval '2 minutes'
  ) THEN
    RAISE EXCEPTION 'Too soon. Wait before another memory game.';
  END IF;
  INSERT INTO public.solo_game_sessions (user_id, game_type, payload, expires_at)
  VALUES (v_user, 'memory', jsonb_build_object('pairs', 8), now() + interval '45 minutes')
  RETURNING id INTO v_session_id;
  RETURN jsonb_build_object('session_id', v_session_id);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.complete_memory_session(p_session_id uuid, p_moves integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_profile record;
  v_row record;
  v_points integer := 25;
  v_balance integer;
  v_moves integer := COALESCE(p_moves, 0);
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF v_moves < 8 OR v_moves > 400 THEN
    RAISE EXCEPTION 'Invalid move count for memory completion';
  END IF;

  SELECT * INTO v_row FROM public.solo_game_sessions
  WHERE id = p_session_id AND user_id = v_user AND game_type = 'memory'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid session'; END IF;
  IF v_row.claimed THEN RAISE EXCEPTION 'Session already claimed'; END IF;
  IF v_row.expires_at < now() THEN RAISE EXCEPTION 'Session expired'; END IF;

  SELECT points_balance, total_points_earned INTO v_profile
  FROM public.user_profiles WHERE id = v_user;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);
  UPDATE public.user_profiles
  SET points_balance = COALESCE(points_balance, 0) + v_points,
      total_points_earned = COALESCE(total_points_earned, 0) + v_points,
      updated_date = now()
  WHERE id = v_user
  RETURNING points_balance INTO v_balance;
  PERFORM set_config('app.bypass_guard', 'off', true);

  INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
  VALUES (v_user, v_points, 'memory', 'Memory ukonczone', p_session_id::text, v_balance);

  INSERT INTO public.game_scores (user_id, game_type, score, points_earned, created_by)
  VALUES (v_user, 'memory', v_moves, v_points, v_user);

  UPDATE public.solo_game_sessions
  SET claimed = true, points_awarded = v_points
  WHERE id = p_session_id;

  RETURN jsonb_build_object('points', v_points, 'balance_after', v_balance);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.start_minesweeper_session()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_session_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.points_history
    WHERE user_id = v_user AND type = 'minesweeper'
      AND created_date > now() - interval '2 minutes'
  ) THEN
    RAISE EXCEPTION 'Too soon. Wait before another minesweeper game.';
  END IF;
  INSERT INTO public.solo_game_sessions (user_id, game_type, payload, expires_at)
  VALUES (v_user, 'minesweeper', '{}'::jsonb, now() + interval '45 minutes')
  RETURNING id INTO v_session_id;
  RETURN jsonb_build_object('session_id', v_session_id, 'started_at', now());
END;
$fn$;

CREATE OR REPLACE FUNCTION public.complete_minesweeper_session(p_session_id uuid, p_elapsed_sec integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_profile record;
  v_row record;
  v_points integer := 40;
  v_balance integer;
  v_elapsed integer := GREATEST(0, COALESCE(p_elapsed_sec, 0));
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF v_elapsed < 25 OR v_elapsed > 7200 THEN
    RAISE EXCEPTION 'Invalid game duration';
  END IF;

  SELECT * INTO v_row FROM public.solo_game_sessions
  WHERE id = p_session_id AND user_id = v_user AND game_type = 'minesweeper'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid session'; END IF;
  IF v_row.claimed THEN RAISE EXCEPTION 'Session already claimed'; END IF;
  IF v_row.expires_at < now() THEN RAISE EXCEPTION 'Session expired'; END IF;
  IF (now() - v_row.created_date) < interval '25 seconds' THEN
    RAISE EXCEPTION 'Game completed too quickly';
  END IF;

  SELECT points_balance, total_points_earned INTO v_profile
  FROM public.user_profiles WHERE id = v_user;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);
  UPDATE public.user_profiles
  SET points_balance = COALESCE(points_balance, 0) + v_points,
      total_points_earned = COALESCE(total_points_earned, 0) + v_points,
      updated_date = now()
  WHERE id = v_user
  RETURNING points_balance INTO v_balance;
  PERFORM set_config('app.bypass_guard', 'off', true);

  INSERT INTO public.points_history (user_id, amount, type, description, reference_id, balance_after)
  VALUES (v_user, v_points, 'minesweeper', 'Saper wygrany', p_session_id::text, v_balance);

  INSERT INTO public.game_scores (user_id, game_type, score, points_earned, created_by)
  VALUES (v_user, 'minesweeper', v_elapsed, v_points, v_user);

  UPDATE public.solo_game_sessions
  SET claimed = true, points_awarded = v_points
  WHERE id = p_session_id;

  RETURN jsonb_build_object('points', v_points, 'balance_after', v_balance);
END;
$fn$;

REVOKE ALL ON FUNCTION public.start_memory_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_memory_session() TO authenticated;
REVOKE ALL ON FUNCTION public.complete_memory_session(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_memory_session(uuid, integer) TO authenticated;
REVOKE ALL ON FUNCTION public.start_minesweeper_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_minesweeper_session() TO authenticated;
REVOKE ALL ON FUNCTION public.complete_minesweeper_session(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_minesweeper_session(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_solo_game_reward(p_game_type text, p_score integer DEFAULT 0)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
v_game_type text := lower(trim(p_game_type));
BEGIN
IF auth.uid() IS NULL THEN
  RAISE EXCEPTION 'Not authenticated';
END IF;
IF v_game_type IN ('wheel', 'scratch', 'quiz', 'snake', 'memory', 'minesweeper') THEN
  RAISE EXCEPTION 'Use the dedicated game RPC for game type: %', v_game_type;
END IF;
RAISE EXCEPTION 'Unknown game type: %', v_game_type;
END;
$fn$;