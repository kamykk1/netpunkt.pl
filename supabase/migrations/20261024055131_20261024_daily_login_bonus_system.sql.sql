/*
# Daily Login Bonus System (retry with corrected grants)

Fixes: REVOKE/GRANT for OUT-only param functions use empty arg list ().
Re-running is safe — CREATE OR REPLACE, IF NOT EXISTS, ON CONFLICT.
*/

CREATE TABLE IF NOT EXISTS public.daily_login_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  claim_date date NOT NULL DEFAULT current_date,
  streak_day integer NOT NULL CHECK (streak_day >= 1),
  streak_count integer NOT NULL DEFAULT 1 CHECK (streak_count >= 1),
  points_awarded numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_login_claims_user_date
  ON public.daily_login_claims (user_id, claim_date);

CREATE INDEX IF NOT EXISTS idx_daily_login_claims_user
  ON public.daily_login_claims (user_id, created_at DESC);

ALTER TABLE public.daily_login_claims ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON public.daily_login_claims TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_login_claims TO service_role;

DROP POLICY IF EXISTS "select_own_daily_claims" ON public.daily_login_claims;
CREATE POLICY "select_own_daily_claims"
  ON public.daily_login_claims FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_daily_claims" ON public.daily_login_claims;
CREATE POLICY "insert_own_daily_claims"
  ON public.daily_login_claims FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('daily_bonus_enabled', 'true', 'boolean', 'daily_bonus', 'Włącz system codziennego bonusu za logowanie'),
  ('daily_bonus_streak_length', '7', 'integer', 'daily_bonus', 'Liczba dni w cyklu bonusu (domyślnie 7)'),
  ('daily_bonus_day_1', '50', 'integer', 'daily_bonus', 'Bonus za dzień 1'),
  ('daily_bonus_day_2', '75', 'integer', 'daily_bonus', 'Bonus za dzień 2'),
  ('daily_bonus_day_3', '100', 'integer', 'daily_bonus', 'Bonus za dzień 3'),
  ('daily_bonus_day_4', '125', 'integer', 'daily_bonus', 'Bonus za dzień 4'),
  ('daily_bonus_day_5', '150', 'integer', 'daily_bonus', 'Bonus za dzień 5'),
  ('daily_bonus_day_6', '200', 'integer', 'daily_bonus', 'Bonus za dzień 6'),
  ('daily_bonus_day_7', '500', 'integer', 'daily_bonus', 'Bonus za dzień 7 (cykl się resetuje)')
ON CONFLICT (setting_key) DO NOTHING;

CREATE OR REPLACE FUNCTION public._get_daily_bonus_setting(p_key text, p_default integer)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_val text;
BEGIN
  SELECT setting_value INTO v_val
    FROM public.site_settings
    WHERE setting_key = p_key
    LIMIT 1;
  RETURN COALESCE(NULLIF(v_val, NULL)::integer, p_default);
END;
$$;

REVOKE EXECUTE ON FUNCTION public._get_daily_bonus_setting(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._get_daily_bonus_setting(text, integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_daily_bonus_status(
  OUT can_claim boolean,
  OUT cur_streak_day integer,
  OUT cur_streak_count integer,
  OUT next_streak_day integer,
  OUT last_claim_date date,
  OUT enabled boolean,
  OUT streak_length integer,
  OUT day_rewards integer[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_streak_len integer;
  v_last_date date;
  v_last_day integer;
  v_last_count integer;
  v_today date := current_date;
  v_cur_day integer;
  i integer;
BEGIN
  SELECT (setting_value = 'true') INTO enabled
    FROM public.site_settings WHERE setting_key = 'daily_bonus_enabled' LIMIT 1;
  enabled := COALESCE(enabled, true);

  v_streak_len := public._get_daily_bonus_setting('daily_bonus_streak_length', 7);
  streak_length := v_streak_len;
  day_rewards := ARRAY[]::integer[];

  FOR i IN 1..v_streak_len LOOP
    day_rewards := array_append(day_rewards, public._get_daily_bonus_setting('daily_bonus_day_' || i, 50));
  END LOOP;

  SELECT dlc.claim_date, dlc.streak_day, dlc.streak_count
    INTO v_last_date, v_last_day, v_last_count
    FROM public.daily_login_claims dlc
    WHERE dlc.user_id = auth.uid()
    ORDER BY dlc.claim_date DESC
    LIMIT 1;

  last_claim_date := v_last_date;
  cur_streak_count := COALESCE(v_last_count, 0);

  IF v_last_date IS NULL THEN
    can_claim := true;
    v_cur_day := 1;
  ELSIF v_last_date = v_today THEN
    can_claim := false;
    v_cur_day := v_last_day;
  ELSIF v_last_date = v_today - 1 THEN
    can_claim := true;
    v_cur_day := CASE WHEN v_last_day >= v_streak_len THEN 1 ELSE v_last_day + 1 END;
  ELSE
    can_claim := true;
    v_cur_day := 1;
  END IF;

  cur_streak_day := v_cur_day;
  next_streak_day := CASE WHEN v_cur_day >= v_streak_len THEN 1 ELSE v_cur_day + 1 END;
  can_claim := can_claim AND enabled;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_daily_bonus_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_daily_bonus_status() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.claim_daily_login_bonus(
  OUT success boolean,
  OUT points_awarded numeric,
  OUT cur_streak_day integer,
  OUT cur_streak_count integer,
  OUT message text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_enabled boolean;
  v_streak_len integer;
  v_last_date date;
  v_last_day integer;
  v_last_count integer;
  v_today date := current_date;
  v_cur_day integer;
  v_cur_count integer;
  v_reward integer;
  v_rewards integer[] := ARRAY[]::integer[];
  i integer;
BEGIN
  success := false;
  points_awarded := 0;

  SELECT (setting_value = 'true') INTO v_enabled
    FROM public.site_settings WHERE setting_key = 'daily_bonus_enabled' LIMIT 1;
  v_enabled := COALESCE(v_enabled, true);

  IF NOT v_enabled THEN
    message := 'System codziennego bonusu jest wyłączony.';
    RETURN;
  END IF;

  v_streak_len := public._get_daily_bonus_setting('daily_bonus_streak_length', 7);

  FOR i IN 1..v_streak_len LOOP
    v_rewards := array_append(v_rewards, public._get_daily_bonus_setting('daily_bonus_day_' || i, 50));
  END LOOP;

  SELECT dlc.claim_date, dlc.streak_day, dlc.streak_count
    INTO v_last_date, v_last_day, v_last_count
    FROM public.daily_login_claims dlc
    WHERE dlc.user_id = auth.uid()
    ORDER BY dlc.claim_date DESC
    LIMIT 1;

  IF v_last_date = v_today THEN
    cur_streak_day := v_last_day;
    cur_streak_count := v_last_count;
    message := 'Bonus za dzisiaj został już odebrany.';
    RETURN;
  END IF;

  IF v_last_date IS NULL OR v_last_date < v_today - 1 THEN
    v_cur_day := 1;
    v_cur_count := 1;
  ELSIF v_last_date = v_today - 1 THEN
    v_cur_day := CASE WHEN v_last_day >= v_streak_len THEN 1 ELSE v_last_day + 1 END;
    v_cur_count := v_last_count + 1;
  ELSE
    v_cur_day := 1;
    v_cur_count := 1;
  END IF;

  v_reward := COALESCE(v_rewards[v_cur_day], v_rewards[1], 50);

  PERFORM public.award_points_for_user(
    auth.uid(),
    v_reward::numeric,
    'daily_bonus',
    'Codzienny bonus za logowanie (dzień ' || v_cur_day || ')',
    'daily_bonus_' || v_today::text
  );

  INSERT INTO public.daily_login_claims (user_id, claim_date, streak_day, streak_count, points_awarded)
  VALUES (auth.uid(), v_today, v_cur_day, v_cur_count, v_reward::numeric);

  success := true;
  points_awarded := v_reward::numeric;
  cur_streak_day := v_cur_day;
  cur_streak_count := v_cur_count;
  message := 'Bonus odebrany!';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_daily_login_bonus() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_daily_login_bonus() TO authenticated, service_role;
