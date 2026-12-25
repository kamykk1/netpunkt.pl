-- email jest w auth.users, nie w user_profiles (VPS / schemat netpunkt).

CREATE OR REPLACE FUNCTION public.get_current_member_profile()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_row public.user_profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  SELECT au.email INTO v_email
  FROM auth.users au
  WHERE au.id = v_uid;

  SELECT * INTO v_row
  FROM public.user_profiles up
  WHERE up.id = v_uid;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'id', v_uid,
      'email', v_email,
      'is_moderator', false,
      'membership_level', 1,
      'points_balance', 0
    );
  END IF;

  RETURN jsonb_strip_nulls(to_jsonb(v_row) || jsonb_build_object('email', v_email));
END;
$$;

CREATE OR REPLACE FUNCTION public.find_user_by_email(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_target_id uuid;
  v_row public.user_profiles%ROWTYPE;
  v_email text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  SELECT au.id, au.email
  INTO v_target_id, v_email
  FROM auth.users au
  WHERE lower(trim(au.email)) = lower(trim(p_email))
  LIMIT 1;

  IF NOT FOUND OR v_target_id IS NULL OR v_target_id = v_uid THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_row FROM public.user_profiles WHERE id = v_target_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'email', v_email,
    'login', v_row.login,
    'first_name', v_row.first_name,
    'last_name', v_row.last_name,
    'display_name', v_row.display_name,
    'avatar_emoji', v_row.avatar_emoji
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_current_member_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_current_member_profile() TO authenticated;
REVOKE ALL ON FUNCTION public.find_user_by_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_user_by_email(text) TO authenticated;