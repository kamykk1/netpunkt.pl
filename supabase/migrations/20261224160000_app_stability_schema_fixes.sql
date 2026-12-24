/*
  Spójność schematu z frontendem: powiadomienia, promo_codes, kampanie e-mail, guard.
*/

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS reference_id text,
  ADD COLUMN IF NOT EXISTS reference_type text,
  ADD COLUMN IF NOT EXISTS priority text DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS user_email text;

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS promo_codes text;

ALTER TABLE public.email_campaigns
  ADD COLUMN IF NOT EXISTS points_reward integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS content text;

-- Nie pozwól użytkownikowi zmieniać wygaśnięcia planu z klienta (tylko admin / RPC).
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
    IF NEW.advertiser_plan_expires IS DISTINCT FROM OLD.advertiser_plan_expires THEN
      RAISE EXCEPTION 'Advertiser plan expiry can only be changed server-side.';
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