/*
  Publish: profil tylko przez RPC z białą listą pól; reklamodawca przez serwer.
*/

-- Blokada advertiser_plan z klienta (zmiana tylko przez RPC z bypass).
CREATE OR REPLACE FUNCTION public.guard_user_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  bypass boolean;
BEGIN
  bypass := COALESCE(current_setting('app.bypass_guard', true) = 'on', false);

  IF TG_OP = 'INSERT' AND NOT public.is_admin() AND NOT bypass THEN
    IF COALESCE(NEW.is_moderator, false) THEN
      RAISE EXCEPTION 'Privilege escalation is not allowed.';
    END IF;
    IF COALESCE(NEW.is_advertiser, false) THEN
      RAISE EXCEPTION 'Role modification requires admin privileges.';
    END IF;
    IF COALESCE(NEW.is_blocked, false) OR COALESCE(NEW.chat_blocked, false) THEN
      RAISE EXCEPTION 'Block status can only be changed by an admin.';
    END IF;
    IF COALESCE(NEW.invoices_enabled, false) THEN
      RAISE EXCEPTION 'Invoicing can only be enabled by an admin.';
    END IF;
    IF COALESCE(NEW.points_balance, 0) <> 0
       OR COALESCE(NEW.total_points_earned, 0) <> 0
       OR COALESCE(NEW.total_withdrawn, 0) <> 0
       OR COALESCE(NEW.referral_earnings, 0) <> 0
       OR COALESCE(NEW.referral_earnings_level2, 0) <> 0
       OR COALESCE(NEW.referral_earnings_level3, 0) <> 0
       OR COALESCE(NEW.advertiser_balance, 0) <> 0
       OR COALESCE(NEW.cashback_pending, 0) <> 0
       OR COALESCE(NEW.cashback_confirmed, 0) <> 0 THEN
      RAISE EXCEPTION 'Direct balance modification is not allowed.';
    END IF;
    IF NEW.referred_by IS NOT NULL OR NEW.referred_by_level2 IS NOT NULL OR NEW.referred_by_level3 IS NOT NULL THEN
      RAISE EXCEPTION 'Referral relationships can only be changed server-side.';
    END IF;
    IF COALESCE(NEW.referral_count, 0) <> 0 THEN
      RAISE EXCEPTION 'Referral count can only be changed server-side.';
    END IF;
    IF COALESCE(NEW.membership_level, 0) <> 0
       OR NEW.vip_until IS NOT NULL
       OR COALESCE(NEW.active_boost_multiplier, 1) <> 1
       OR NEW.boost_until IS NOT NULL THEN
      RAISE EXCEPTION 'Membership can only be changed server-side.';
    END IF;
    IF COALESCE(NEW.battlepass_level, 0) <> 0 OR COALESCE(NEW.battlepass_xp, 0) <> 0 THEN
      RAISE EXCEPTION 'Battlepass can only be changed server-side.';
    END IF;
    IF COALESCE(NEW.registration_bonus_claimed, false) THEN
      RAISE EXCEPTION 'Registration bonus flag can only be changed server-side.';
    END IF;
    IF COALESCE(NEW.consecutive_logins, 0) <> 0 OR NEW.last_login_date IS NOT NULL THEN
      RAISE EXCEPTION 'Login streak can only be changed server-side.';
    END IF;
    IF COALESCE(NEW.games_won, 0) <> 0 OR COALESCE(NEW.games_played, 0) <> 0
       OR COALESCE(NEW.tournaments_won, 0) <> 0 OR COALESCE(NEW.ads_viewed, 0) <> 0 THEN
      RAISE EXCEPTION 'Statistics can only be changed server-side.';
    END IF;
    IF COALESCE(NEW.elo_rating, 0) <> 0
       OR COALESCE(NEW.season_peak_elo, 0) <> 0
       OR (NEW.current_league IS NOT NULL AND NEW.current_league <> '')
       OR (NEW.last_league IS NOT NULL AND NEW.last_league <> '') THEN
      RAISE EXCEPTION 'Ranking can only be changed server-side.';
    END IF;
    IF NEW.badges IS NOT NULL AND TRIM(NEW.badges::text) NOT IN ('[]', 'null', '') THEN
      RAISE EXCEPTION 'Badges can only be awarded server-side.';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND NOT public.is_admin() AND NOT bypass THEN
    IF NEW.is_moderator IS DISTINCT FROM OLD.is_moderator THEN
      RAISE EXCEPTION 'Privilege escalation is not allowed.';
    END IF;
    IF NEW.is_advertiser IS DISTINCT FROM OLD.is_advertiser THEN
      RAISE EXCEPTION 'Role modification requires admin privileges.';
    END IF;
    IF NEW.advertiser_plan IS DISTINCT FROM OLD.advertiser_plan THEN
      RAISE EXCEPTION 'Advertiser plan can only be changed server-side.';
    END IF;
    IF NEW.is_blocked IS DISTINCT FROM OLD.is_blocked THEN
      RAISE EXCEPTION 'Block status can only be changed by an admin.';
    END IF;
    IF NEW.chat_blocked IS DISTINCT FROM OLD.chat_blocked THEN
      RAISE EXCEPTION 'Chat block status can only be changed by an admin.';
    END IF;
    IF NEW.fraud_score IS DISTINCT FROM OLD.fraud_score THEN
      RAISE EXCEPTION 'Fraud score can only be changed server-side.';
    END IF;
    IF NEW.invoices_enabled IS DISTINCT FROM OLD.invoices_enabled THEN
      RAISE EXCEPTION 'Invoicing can only be enabled by an admin.';
    END IF;
    IF NEW.points_balance IS DISTINCT FROM OLD.points_balance THEN
      RAISE EXCEPTION 'Direct balance modification is not allowed.';
    END IF;
    IF NEW.total_points_earned IS DISTINCT FROM OLD.total_points_earned THEN
      RAISE EXCEPTION 'Direct modification of total_points_earned is not allowed.';
    END IF;
    IF NEW.total_withdrawn IS DISTINCT FROM OLD.total_withdrawn THEN
      RAISE EXCEPTION 'Direct modification of total_withdrawn is not allowed.';
    END IF;
    IF NEW.referral_earnings IS DISTINCT FROM OLD.referral_earnings THEN
      RAISE EXCEPTION 'Direct modification of referral_earnings is not allowed.';
    END IF;
    IF NEW.referral_earnings_level2 IS DISTINCT FROM OLD.referral_earnings_level2 THEN
      RAISE EXCEPTION 'Direct modification of referral_earnings_level2 is not allowed.';
    END IF;
    IF NEW.referral_earnings_level3 IS DISTINCT FROM OLD.referral_earnings_level3 THEN
      RAISE EXCEPTION 'Direct modification of referral_earnings_level3 is not allowed.';
    END IF;
    IF NEW.advertiser_balance IS DISTINCT FROM OLD.advertiser_balance THEN
      RAISE EXCEPTION 'Direct modification of advertiser_balance is not allowed.';
    END IF;
    IF NEW.cashback_pending IS DISTINCT FROM OLD.cashback_pending THEN
      RAISE EXCEPTION 'Direct modification of cashback_pending is not allowed.';
    END IF;
    IF NEW.cashback_confirmed IS DISTINCT FROM OLD.cashback_confirmed THEN
      RAISE EXCEPTION 'Direct modification of cashback_confirmed is not allowed.';
    END IF;
    IF OLD.referral_code IS NOT NULL AND NEW.referral_code IS DISTINCT FROM OLD.referral_code THEN
      RAISE EXCEPTION 'Referral code cannot be changed.';
    END IF;
    IF NEW.referred_by IS DISTINCT FROM OLD.referred_by
       OR NEW.referred_by_level2 IS DISTINCT FROM OLD.referred_by_level2
       OR NEW.referred_by_level3 IS DISTINCT FROM OLD.referred_by_level3 THEN
      RAISE EXCEPTION 'Referral relationships can only be changed server-side.';
    END IF;
    IF NEW.referral_count IS DISTINCT FROM OLD.referral_count THEN
      RAISE EXCEPTION 'Referral count can only be changed server-side.';
    END IF;
    IF NEW.membership_level IS DISTINCT FROM OLD.membership_level THEN
      RAISE EXCEPTION 'Membership level can only be changed server-side.';
    END IF;
    IF NEW.vip_until IS DISTINCT FROM OLD.vip_until THEN
      RAISE EXCEPTION 'VIP status can only be changed server-side.';
    END IF;
    IF NEW.active_boost_multiplier IS DISTINCT FROM OLD.active_boost_multiplier THEN
      RAISE EXCEPTION 'Boost multiplier can only be changed server-side.';
    END IF;
    IF NEW.boost_until IS DISTINCT FROM OLD.boost_until THEN
      RAISE EXCEPTION 'Boost status can only be changed server-side.';
    END IF;
    IF NEW.battlepass_level IS DISTINCT FROM OLD.battlepass_level THEN
      RAISE EXCEPTION 'Battlepass level can only be changed server-side.';
    END IF;
    IF NEW.battlepass_xp IS DISTINCT FROM OLD.battlepass_xp THEN
      RAISE EXCEPTION 'Battlepass XP can only be changed server-side.';
    END IF;
    IF NEW.owned_avatars IS DISTINCT FROM OLD.owned_avatars
       OR NEW.owned_emojis IS DISTINCT FROM OLD.owned_emojis
       OR NEW.owned_frames IS DISTINCT FROM OLD.owned_frames THEN
      RAISE EXCEPTION 'Owned items can only be changed by a purchase.';
    END IF;
    IF NEW.active_frame IS DISTINCT FROM OLD.active_frame
       AND NEW.active_frame IS NOT NULL
       AND COALESCE(NEW.owned_frames, '[]') NOT LIKE '%' || NEW.active_frame || '%' THEN
      RAISE EXCEPTION 'You do not own this frame.';
    END IF;
    IF NEW.badges IS DISTINCT FROM OLD.badges THEN
      RAISE EXCEPTION 'Badges can only be awarded server-side.';
    END IF;
    IF NEW.elo_rating IS DISTINCT FROM OLD.elo_rating
       OR NEW.season_peak_elo IS DISTINCT FROM OLD.season_peak_elo
       OR NEW.current_league IS DISTINCT FROM OLD.current_league
       OR NEW.last_league IS DISTINCT FROM OLD.last_league THEN
      RAISE EXCEPTION 'Ranking can only be changed server-side.';
    END IF;
    IF NEW.games_won IS DISTINCT FROM OLD.games_won
       OR NEW.games_played IS DISTINCT FROM OLD.games_played
       OR NEW.tournaments_won IS DISTINCT FROM OLD.tournaments_won THEN
      RAISE EXCEPTION 'Game statistics can only be changed server-side.';
    END IF;
    IF NEW.ads_viewed IS DISTINCT FROM OLD.ads_viewed
       AND NEW.ads_viewed <> COALESCE(OLD.ads_viewed, 0) + 1 THEN
      RAISE EXCEPTION 'Ad view counter can only be incremented by one.';
    END IF;
    IF NEW.registration_bonus_claimed IS DISTINCT FROM OLD.registration_bonus_claimed THEN
      RAISE EXCEPTION 'Registration bonus flag can only be changed server-side.';
    END IF;
    IF NEW.consecutive_logins IS DISTINCT FROM OLD.consecutive_logins
       OR NEW.last_login_date IS DISTINCT FROM OLD.last_login_date THEN
      RAISE EXCEPTION 'Login streak can only be changed server-side.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_member_profile(p_patch jsonb)
RETURNS public.user_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_allowed text[] := ARRAY[
    'first_name', 'last_name', 'phone_number', 'street_address', 'postal_code', 'city', 'country', 'date_of_birth',
    'company_name', 'company_nip', 'company_address', 'company_logo_url', 'company_description',
    'email_notifications', 'push_notifications',
    'avatar_emoji', 'avatar_url', 'active_frame', 'promo_codes', 'display_name', 'referral_code'
  ];
  v_key text;
  v_row public.user_profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;
  IF p_patch IS NULL OR p_patch = '{}'::jsonb THEN
    RAISE EXCEPTION 'Empty profile patch.';
  END IF;

  FOR v_key IN SELECT jsonb_object_keys(p_patch)
  LOOP
    IF NOT v_key = ANY (v_allowed) THEN
      RAISE EXCEPTION 'Field % cannot be updated from the client.', v_key;
    END IF;
  END LOOP;

  IF p_patch ? 'referral_code' THEN
    IF EXISTS (
      SELECT 1 FROM public.user_profiles
       WHERE id = v_uid AND referral_code IS NOT NULL AND btrim(referral_code) <> ''
    ) THEN
      RAISE EXCEPTION 'Referral code cannot be changed.';
    END IF;
    IF length(btrim(p_patch->>'referral_code')) < 4 OR length(btrim(p_patch->>'referral_code')) > 32 THEN
      RAISE EXCEPTION 'Invalid referral code length.';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.user_profiles
       WHERE upper(btrim(referral_code)) = upper(btrim(p_patch->>'referral_code'))
         AND id <> v_uid
    ) THEN
      RAISE EXCEPTION 'Referral code already taken.';
    END IF;
  END IF;

  UPDATE public.user_profiles u
     SET
       first_name = CASE WHEN p_patch ? 'first_name' THEN NULLIF(p_patch->>'first_name', '') ELSE u.first_name END,
       last_name = CASE WHEN p_patch ? 'last_name' THEN NULLIF(p_patch->>'last_name', '') ELSE u.last_name END,
       phone_number = CASE WHEN p_patch ? 'phone_number' THEN NULLIF(p_patch->>'phone_number', '') ELSE u.phone_number END,
       street_address = CASE WHEN p_patch ? 'street_address' THEN NULLIF(p_patch->>'street_address', '') ELSE u.street_address END,
       postal_code = CASE WHEN p_patch ? 'postal_code' THEN NULLIF(p_patch->>'postal_code', '') ELSE u.postal_code END,
       city = CASE WHEN p_patch ? 'city' THEN NULLIF(p_patch->>'city', '') ELSE u.city END,
       country = CASE WHEN p_patch ? 'country' THEN NULLIF(p_patch->>'country', '') ELSE u.country END,
       date_of_birth = CASE WHEN p_patch ? 'date_of_birth' THEN NULLIF(p_patch->>'date_of_birth', '') ELSE u.date_of_birth END,
       company_name = CASE WHEN p_patch ? 'company_name' THEN NULLIF(p_patch->>'company_name', '') ELSE u.company_name END,
       company_nip = CASE WHEN p_patch ? 'company_nip' THEN NULLIF(p_patch->>'company_nip', '') ELSE u.company_nip END,
       company_address = CASE WHEN p_patch ? 'company_address' THEN NULLIF(p_patch->>'company_address', '') ELSE u.company_address END,
       company_logo_url = CASE WHEN p_patch ? 'company_logo_url' THEN NULLIF(p_patch->>'company_logo_url', '') ELSE u.company_logo_url END,
       company_description = CASE WHEN p_patch ? 'company_description' THEN NULLIF(p_patch->>'company_description', '') ELSE u.company_description END,
       email_notifications = CASE WHEN p_patch ? 'email_notifications' THEN (p_patch->>'email_notifications')::boolean ELSE u.email_notifications END,
       push_notifications = CASE WHEN p_patch ? 'push_notifications' THEN (p_patch->>'push_notifications')::boolean ELSE u.push_notifications END,
       avatar_emoji = CASE WHEN p_patch ? 'avatar_emoji' THEN NULLIF(p_patch->>'avatar_emoji', '') ELSE u.avatar_emoji END,
       avatar_url = CASE WHEN p_patch ? 'avatar_url' THEN NULLIF(p_patch->>'avatar_url', '') ELSE u.avatar_url END,
       active_frame = CASE WHEN p_patch ? 'active_frame' THEN NULLIF(p_patch->>'active_frame', '') ELSE u.active_frame END,
       promo_codes = CASE WHEN p_patch ? 'promo_codes' THEN p_patch->>'promo_codes' ELSE u.promo_codes END,
       display_name = CASE WHEN p_patch ? 'display_name' THEN NULLIF(p_patch->>'display_name', '') ELSE u.display_name END,
       referral_code = CASE
         WHEN p_patch ? 'referral_code' AND (u.referral_code IS NULL OR btrim(u.referral_code) = '')
           THEN upper(btrim(p_patch->>'referral_code'))
         ELSE u.referral_code
       END,
       updated_date = now()
   WHERE u.id = v_uid
   RETURNING * INTO v_row;

  RETURN v_row;
END;
$function$;

REVOKE ALL ON FUNCTION public.update_member_profile(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_member_profile(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public._normalize_advertiser_plan(p_plan text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE lower(trim(COALESCE(p_plan, '')))
    WHEN 'starter' THEN 'starter'
    WHEN 'pro' THEN 'pro'
    WHEN 'business' THEN 'business'
    WHEN 'enterprise' THEN 'enterprise'
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION public.register_advertiser(p_plan text, p_data jsonb DEFAULT '{}'::jsonb)
RETURNS public.user_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_plan text;
  v_row public.user_profiles;
  d jsonb := COALESCE(p_data, '{}'::jsonb);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;
  v_plan := public._normalize_advertiser_plan(p_plan);
  IF v_plan IS NULL THEN
    RAISE EXCEPTION 'Invalid advertiser plan.';
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);

  UPDATE public.user_profiles u
     SET is_advertiser = true,
         advertiser_plan = v_plan,
         advertiser_balance = COALESCE(u.advertiser_balance, 0),
         advertiser_entity_type = NULLIF(d->>'advertiser_entity_type', ''),
         billing_email = NULLIF(d->>'billing_email', ''),
         phone = NULLIF(d->>'phone', ''),
         website = NULLIF(d->>'website', ''),
         advertiser_country = NULLIF(d->>'advertiser_country', ''),
         company_name = COALESCE(NULLIF(d->>'company_name', ''), u.company_name),
         company_nip = COALESCE(NULLIF(d->>'company_nip', ''), u.company_nip),
         company_regon = NULLIF(d->>'company_regon', ''),
         company_krs = NULLIF(d->>'company_krs', ''),
         company_address = COALESCE(NULLIF(d->>'company_address', ''), u.company_address),
         company_city = NULLIF(d->>'company_city', ''),
         company_postal = NULLIF(d->>'company_postal', ''),
         advertiser_first_name = NULLIF(d->>'advertiser_first_name', ''),
         advertiser_last_name = NULLIF(d->>'advertiser_last_name', ''),
         pesel = NULLIF(d->>'pesel', ''),
         id_number = NULLIF(d->>'id_number', ''),
         personal_address = NULLIF(d->>'personal_address', ''),
         personal_city = NULLIF(d->>'personal_city', ''),
         personal_postal = NULLIF(d->>'personal_postal', ''),
         birth_date = NULLIF(d->>'birth_date', ''),
         updated_date = now()
   WHERE u.id = v_uid
   RETURNING * INTO v_row;

  PERFORM set_config('app.bypass_guard', 'off', true);
  RETURN v_row;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_advertiser_plan(p_plan text)
RETURNS public.user_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_plan text;
  v_row public.user_profiles;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
  v_plan := public._normalize_advertiser_plan(p_plan);
  IF v_plan IS NULL THEN RAISE EXCEPTION 'Invalid advertiser plan.'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.user_profiles WHERE id = v_uid AND is_advertiser = true) THEN
    RAISE EXCEPTION 'Not an advertiser.';
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);
  UPDATE public.user_profiles SET advertiser_plan = v_plan, updated_date = now()
   WHERE id = v_uid RETURNING * INTO v_row;
  PERFORM set_config('app.bypass_guard', 'off', true);
  RETURN v_row;
END;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_advertiser_subscription()
RETURNS public.user_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.user_profiles;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
  PERFORM set_config('app.bypass_guard', 'on', true);
  UPDATE public.user_profiles
     SET is_advertiser = false,
         advertiser_plan = NULL,
         updated_date = now()
   WHERE id = v_uid
   RETURNING * INTO v_row;
  PERFORM set_config('app.bypass_guard', 'off', true);
  RETURN v_row;
END;
$function$;

REVOKE ALL ON FUNCTION public.register_advertiser(text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_advertiser_plan(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cancel_advertiser_subscription() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_advertiser(text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_advertiser_plan(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_advertiser_subscription() TO authenticated;