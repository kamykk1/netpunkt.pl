-- Czytelnik może zobaczyć profile osób z drzewa poleceń (lista poleconych).

DROP POLICY IF EXISTS users_select_referral_tree ON public.user_profiles;
CREATE POLICY users_select_referral_tree ON public.user_profiles
  FOR SELECT TO authenticated
  USING (
    referred_by = (SELECT up.referral_code FROM public.user_profiles up WHERE up.id = auth.uid())
    OR referred_by_level2 = (SELECT up.referral_code FROM public.user_profiles up WHERE up.id = auth.uid())
    OR referred_by_level3 = (SELECT up.referral_code FROM public.user_profiles up WHERE up.id = auth.uid())
  );

COMMENT ON POLICY users_select_referral_tree ON public.user_profiles IS
  'Użytkownik widzi poleconych (poziomy 1–3) po referral_code — strona Program poleceń.';

DROP POLICY IF EXISTS users_select_moderators ON public.user_profiles;
CREATE POLICY users_select_moderators ON public.user_profiles
  FOR SELECT TO authenticated
  USING (COALESCE(is_moderator, false) = true);

DROP POLICY IF EXISTS users_select_game_peers ON public.user_profiles;
CREATE POLICY users_select_game_peers ON public.user_profiles
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.game_rooms gr
      WHERE (
        (gr.player1_id = auth.uid() AND gr.player2_id = user_profiles.id)
        OR (gr.player2_id = auth.uid() AND gr.player1_id = user_profiles.id)
      )
    )
  );

DROP POLICY IF EXISTS users_select_friend_profiles ON public.user_profiles;
CREATE POLICY users_select_friend_profiles ON public.user_profiles
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
        AND (
          (f.requester_id = auth.uid() AND f.addressee_id = user_profiles.id)
          OR (f.addressee_id = auth.uid() AND f.requester_id = user_profiles.id)
        )
    )
  );

CREATE OR REPLACE FUNCTION public.find_user_by_email(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.user_profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  SELECT * INTO v_row
  FROM public.user_profiles
  WHERE lower(trim(email)) = lower(trim(p_email))
  LIMIT 1;

  IF NOT FOUND OR v_row.id = v_uid THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'email', v_row.email,
    'login', v_row.login,
    'first_name', v_row.first_name,
    'last_name', v_row.last_name,
    'display_name', v_row.display_name,
    'avatar_emoji', v_row.avatar_emoji
  );
END;
$$;

REVOKE ALL ON FUNCTION public.find_user_by_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_user_by_email(text) TO authenticated;

-- Moderacja czatu z panelu zgłoszeń gier.
CREATE OR REPLACE FUNCTION public.admin_update_user(p_user_id uuid, p_data jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_old_balance integer;
  v_new_balance integer;
  v_delta integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized.';
  END IF;

  SELECT points_balance INTO v_old_balance
  FROM public.user_profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found.';
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);

  UPDATE public.user_profiles SET
    first_name       = COALESCE(p_data->>'first_name', first_name),
    last_name        = COALESCE(p_data->>'last_name', last_name),
    phone_number     = COALESCE(p_data->>'phone_number', phone_number),
    street_address   = COALESCE(p_data->>'street_address', street_address),
    postal_code      = COALESCE(p_data->>'postal_code', postal_code),
    city             = COALESCE(p_data->>'city', city),
    country          = COALESCE(p_data->>'country', country),
    date_of_birth    = COALESCE((p_data->>'date_of_birth')::date, date_of_birth),
    points_balance   = COALESCE((p_data->>'points_balance')::integer, points_balance),
    membership_level = COALESCE((p_data->>'membership_level')::integer, membership_level),
    is_moderator     = COALESCE((p_data->>'is_moderator')::boolean, is_moderator),
    is_blocked       = COALESCE((p_data->>'is_blocked')::boolean, is_blocked),
    chat_blocked     = COALESCE((p_data->>'chat_blocked')::boolean, chat_blocked),
    login            = COALESCE(NULLIF(trim(p_data->>'login'), ''), login),
    updated_date     = now()
  WHERE id = p_user_id
  RETURNING points_balance INTO v_new_balance;

  IF NOT FOUND THEN
    PERFORM set_config('app.bypass_guard', 'off', true);
    RAISE EXCEPTION 'User not found.';
  END IF;

  PERFORM set_config('app.bypass_guard', 'off', true);

  v_delta := v_new_balance - v_old_balance;
  IF v_delta <> 0 THEN
    INSERT INTO public.points_history (user_id, amount, type, description, balance_after)
    VALUES (p_user_id, v_delta, 'admin_adjustment', 'Korekta administratora', v_new_balance);
  END IF;
END;
$$;