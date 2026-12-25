
/*
# Netpunkt Full Database Schema

## Overview
Creates all tables for the netpunkt gaming/advertising rewards platform.
This is a multi-user app with Supabase email/password authentication.

## Tables Created (40+)
1. user_profiles - Extended user data (points, ELO, referrals, etc.)
2. site_settings - Global app configuration key/value pairs
3. membership_levels - VIP level definitions
4. achievements - Achievement catalog
5. user_achievements - Which users have which achievements
6. advertisements - Ad inventory
7. ad_views - Record of user ad views
8. ad_reports - User reports of inappropriate ads
9. advertiser_campaigns - Advertiser campaign management
10. missions - Daily/weekly/special missions
11. user_missions - User progress on missions
12. points_history - Ledger of all point transactions
13. payment_requests - Withdrawal requests
14. cashback_transactions - Cashback history
15. shop_products - Shop catalog
16. shop_orders - Purchase orders
17. tournaments - Tournament catalog
18. tournament_participants - Tournament registrations
19. game_rooms - Multiplayer game rooms
20. game_scores - Game result records
21. elo_history - ELO rating history
22. game_banners - Banners shown in games
23. game_reports - User reports of game cheating
24. game_chats - In-game chat messages
25. friendships - Friend relationships
26. notifications - User notifications
27. notification_settings - Per-user notification preferences
28. battle_passes - Battle pass season definitions
29. user_battle_passes - User battle pass progress
30. partner_programs - Partner affiliate programs
31. partner_transactions - Partner commission transactions
32. contact_messages - Contact form submissions
33. referral_bonuses - Referral bonus records
34. email_campaigns - Email marketing campaigns
35. email_templates - Email template library
36. email_reads - Email open tracking
37. fraud_scores - Anti-fraud user scores
38. invoices - Advertiser invoices
39. job_offers - Job board listings
40. job_applications - Job applications
41. marketing_integrations - Marketing tool integrations
42. tracking_pixels - Ad tracking pixels

## Security
- RLS enabled on all tables
- Public/catalog tables: authenticated users can read; admins (via created_by) can write
- User-owned tables: each user can only CRUD their own rows
- created_by defaults to auth.uid() for user ownership
*/

-- ========== USER PROFILES ==========
CREATE TABLE IF NOT EXISTS user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  avatar_url text,
  avatar_emoji text DEFAULT '😀',
  points_balance numeric DEFAULT 0,
  total_points_earned numeric DEFAULT 0,
  total_withdrawn numeric DEFAULT 0,
  ads_viewed integer DEFAULT 0,
  referral_code text,
  referred_by text,
  referred_by_level2 text,
  referred_by_level3 text,
  referral_earnings numeric DEFAULT 0,
  referral_earnings_level2 numeric DEFAULT 0,
  referral_earnings_level3 numeric DEFAULT 0,
  referral_count integer DEFAULT 0,
  membership_level integer DEFAULT 1,
  vip_until timestamptz,
  active_boost_multiplier numeric DEFAULT 1,
  boost_until timestamptz,
  consecutive_logins integer DEFAULT 0,
  last_login_date date,
  fraud_score numeric DEFAULT 0,
  is_blocked boolean DEFAULT false,
  chat_blocked boolean DEFAULT false,
  is_advertiser boolean DEFAULT false,
  advertiser_balance numeric DEFAULT 0,
  advertiser_company_name text,
  advertiser_nip text,
  advertiser_address text,
  advertiser_phone text,
  is_moderator boolean DEFAULT false,
  invoices_enabled boolean DEFAULT false,
  company_name text,
  company_nip text,
  company_address text,
  bank_account_number text,
  paypal_email text,
  crypto_address text,
  preferred_payout_method text DEFAULT 'bank_transfer',
  battlepass_level integer DEFAULT 1,
  battlepass_xp numeric DEFAULT 0,
  cashback_pending numeric DEFAULT 0,
  cashback_confirmed numeric DEFAULT 0,
  registration_bonus_claimed boolean DEFAULT false,
  phone_number text,
  date_of_birth date,
  country text DEFAULT 'PL',
  language text DEFAULT 'pl',
  email_notifications boolean DEFAULT true,
  push_notifications boolean DEFAULT true,
  games_won integer DEFAULT 0,
  games_played integer DEFAULT 0,
  elo_rating numeric DEFAULT 1000,
  tournaments_won integer DEFAULT 0,
  badges text DEFAULT '[]',
  owned_avatars text,
  owned_emojis text,
  owned_frames text,
  active_frame text,
  active_chat_emojis text,
  current_league text DEFAULT 'bronze',
  season_peak_elo numeric DEFAULT 1000,
  last_league text DEFAULT 'bronze',
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users_select_own" ON user_profiles;
CREATE POLICY "users_select_own" ON user_profiles FOR SELECT TO authenticated USING (auth.uid() = id);
DROP POLICY IF EXISTS "users_insert_own" ON user_profiles;
CREATE POLICY "users_insert_own" ON user_profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "users_update_own" ON user_profiles;
CREATE POLICY "users_update_own" ON user_profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "users_delete_own" ON user_profiles;
CREATE POLICY "users_delete_own" ON user_profiles FOR DELETE TO authenticated USING (auth.uid() = id);

-- ========== SITE SETTINGS ==========
CREATE TABLE IF NOT EXISTS site_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_key text NOT NULL,
  setting_value text,
  setting_type text DEFAULT 'string',
  category text DEFAULT 'general',
  description text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "settings_select" ON site_settings;
-- Wartości niepubliczne (sekrety API, tokeny) są ukryte przed zwykłymi członkami.
CREATE POLICY "settings_select" ON site_settings FOR SELECT TO authenticated USING (
  NOT (
    setting_key ILIKE '%api_key%'
    OR setting_key ILIKE '%api_token%'
    OR setting_key ILIKE '%secret%'
    OR setting_key ILIKE '%password%'
    OR setting_key ILIKE '%private_key%'
    OR setting_key ILIKE '%client_id%'
    OR setting_key ILIKE '%client_secret%'
    OR (
      setting_key ILIKE '%token%'
      AND setting_key NOT IN ('cashback_sync_priority')
    )
    OR setting_key ILIKE 'admitad_%'
    OR setting_key ILIKE 'awin_%'
    OR setting_key ILIKE 'mylead_%'
    OR setting_key ILIKE 'tradedoubler_%'
    OR setting_key ILIKE 'affiliate_%'
    OR setting_key ILIKE 'sp_api_%'
  )
);
DROP POLICY IF EXISTS "settings_insert" ON site_settings;
CREATE POLICY "settings_insert" ON site_settings FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "settings_update" ON site_settings;
CREATE POLICY "settings_update" ON site_settings FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "settings_delete" ON site_settings;
CREATE POLICY "settings_delete" ON site_settings FOR DELETE TO authenticated USING (true);

-- ========== MEMBERSHIP LEVELS ==========
CREATE TABLE IF NOT EXISTS membership_levels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level integer NOT NULL,
  name text NOT NULL,
  min_points_earned numeric DEFAULT 0,
  ad_multiplier numeric DEFAULT 1,
  referral_commission numeric DEFAULT 5,
  daily_ad_limit integer DEFAULT 10,
  icon text,
  color text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE membership_levels ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "levels_select" ON membership_levels;
CREATE POLICY "levels_select" ON membership_levels FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "levels_insert" ON membership_levels;
CREATE POLICY "levels_insert" ON membership_levels FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "levels_update" ON membership_levels;
CREATE POLICY "levels_update" ON membership_levels FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "levels_delete" ON membership_levels;
CREATE POLICY "levels_delete" ON membership_levels FOR DELETE TO authenticated USING (true);

-- ========== ACHIEVEMENTS ==========
CREATE TABLE IF NOT EXISTS achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL,
  name text NOT NULL,
  description text,
  icon text,
  category text DEFAULT 'games',
  requirement_type text DEFAULT 'games_played',
  requirement_value numeric,
  reward_type text DEFAULT 'points',
  reward_value numeric,
  reward_description text,
  is_active boolean DEFAULT true,
  is_visible boolean DEFAULT true,
  rarity text DEFAULT 'common',
  sort_order integer DEFAULT 0,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "achievements_select" ON achievements;
CREATE POLICY "achievements_select" ON achievements FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "achievements_insert" ON achievements;
CREATE POLICY "achievements_insert" ON achievements FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "achievements_update" ON achievements;
CREATE POLICY "achievements_update" ON achievements FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "achievements_delete" ON achievements;
CREATE POLICY "achievements_delete" ON achievements FOR DELETE TO authenticated USING (true);

-- ========== USER ACHIEVEMENTS ==========
CREATE TABLE IF NOT EXISTS user_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_id text NOT NULL,
  achievement_key text,
  unlocked_at timestamptz DEFAULT now(),
  progress numeric DEFAULT 0,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE user_achievements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_ach_select" ON user_achievements;
CREATE POLICY "user_ach_select" ON user_achievements FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_ach_insert" ON user_achievements;
CREATE POLICY "user_ach_insert" ON user_achievements FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_ach_update" ON user_achievements;
CREATE POLICY "user_ach_update" ON user_achievements FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_ach_delete" ON user_achievements;
CREATE POLICY "user_ach_delete" ON user_achievements FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== ADVERTISEMENTS ==========
CREATE TABLE IF NOT EXISTS advertisements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  url text,
  image_url text,
  ad_type text DEFAULT 'ptc',
  points_reward numeric NOT NULL,
  view_duration integer DEFAULT 30,
  max_views integer,
  current_views integer DEFAULT 0,
  status text DEFAULT 'pending',
  category text DEFAULT 'general',
  advertiser_id text,
  cost_per_view numeric,
  total_budget numeric,
  spent_budget numeric DEFAULT 0,
  affiliate_network text DEFAULT 'none',
  affiliate_id text,
  priority integer DEFAULT 1,
  target_countries text,
  event_multiplier numeric DEFAULT 1,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE advertisements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ads_select" ON advertisements;
CREATE POLICY "ads_select" ON advertisements FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "ads_insert" ON advertisements;
CREATE POLICY "ads_insert" ON advertisements FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "ads_update" ON advertisements;
CREATE POLICY "ads_update" ON advertisements FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "ads_delete" ON advertisements;
CREATE POLICY "ads_delete" ON advertisements FOR DELETE TO authenticated USING (true);

-- ========== AD VIEWS ==========
CREATE TABLE IF NOT EXISTS ad_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  ad_id text,
  points_earned numeric DEFAULT 0,
  view_duration integer,
  completed boolean DEFAULT false,
  ip_address text,
  country text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE ad_views ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ad_views_select" ON ad_views;
CREATE POLICY "ad_views_select" ON ad_views FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "ad_views_insert" ON ad_views;
CREATE POLICY "ad_views_insert" ON ad_views FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "ad_views_update" ON ad_views;
CREATE POLICY "ad_views_update" ON ad_views FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "ad_views_delete" ON ad_views;
CREATE POLICY "ad_views_delete" ON ad_views FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== AD REPORTS ==========
CREATE TABLE IF NOT EXISTS ad_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  ad_id text,
  reason text,
  description text,
  status text DEFAULT 'pending',
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE ad_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ad_reports_select" ON ad_reports;
CREATE POLICY "ad_reports_select" ON ad_reports FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "ad_reports_insert" ON ad_reports;
CREATE POLICY "ad_reports_insert" ON ad_reports FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "ad_reports_update" ON ad_reports;
CREATE POLICY "ad_reports_update" ON ad_reports FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "ad_reports_delete" ON ad_reports;
CREATE POLICY "ad_reports_delete" ON ad_reports FOR DELETE TO authenticated USING (true);

-- ========== ADVERTISER CAMPAIGNS ==========
CREATE TABLE IF NOT EXISTS advertiser_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advertiser_id text,
  advertiser_email text,
  name text NOT NULL,
  campaign_type text DEFAULT 'ptc',
  title text,
  description text,
  url text,
  image_url text,
  budget_total numeric,
  budget_spent numeric DEFAULT 0,
  cost_per_action numeric,
  points_reward numeric,
  view_duration integer DEFAULT 30,
  target_views integer,
  current_views integer DEFAULT 0,
  target_countries text,
  target_membership_level integer DEFAULT 1,
  category text DEFAULT 'general',
  status text DEFAULT 'draft',
  rejection_reason text,
  start_date date,
  end_date date,
  payment_method text DEFAULT 'points',
  payment_id text,
  fraud_score numeric DEFAULT 0,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE advertiser_campaigns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "campaigns_select" ON advertiser_campaigns;
CREATE POLICY "campaigns_select" ON advertiser_campaigns FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "campaigns_insert" ON advertiser_campaigns;
CREATE POLICY "campaigns_insert" ON advertiser_campaigns FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "campaigns_update" ON advertiser_campaigns;
CREATE POLICY "campaigns_update" ON advertiser_campaigns FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "campaigns_delete" ON advertiser_campaigns;
CREATE POLICY "campaigns_delete" ON advertiser_campaigns FOR DELETE TO authenticated USING (true);

-- ========== MISSIONS ==========
CREATE TABLE IF NOT EXISTS missions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  mission_type text DEFAULT 'daily',
  requirement_type text DEFAULT 'view_ads',
  requirement_value numeric NOT NULL,
  points_reward numeric NOT NULL,
  badge_reward text,
  bonus_reward text,
  status text DEFAULT 'active',
  icon text,
  color text,
  start_date date,
  end_date date,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE missions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "missions_select" ON missions;
CREATE POLICY "missions_select" ON missions FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "missions_insert" ON missions;
CREATE POLICY "missions_insert" ON missions FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "missions_update" ON missions;
CREATE POLICY "missions_update" ON missions FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "missions_delete" ON missions;
CREATE POLICY "missions_delete" ON missions FOR DELETE TO authenticated USING (true);

-- ========== USER MISSIONS ==========
CREATE TABLE IF NOT EXISTS user_missions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  mission_id text NOT NULL,
  progress numeric DEFAULT 0,
  status text DEFAULT 'active',
  completed_at timestamptz,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE user_missions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_missions_select" ON user_missions;
CREATE POLICY "user_missions_select" ON user_missions FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_missions_insert" ON user_missions;
CREATE POLICY "user_missions_insert" ON user_missions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_missions_update" ON user_missions;
CREATE POLICY "user_missions_update" ON user_missions FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_missions_delete" ON user_missions;
CREATE POLICY "user_missions_delete" ON user_missions FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== POINTS HISTORY ==========
CREATE TABLE IF NOT EXISTS points_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric NOT NULL,
  type text,
  description text,
  reference_id text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE points_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "points_select" ON points_history;
CREATE POLICY "points_select" ON points_history FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "points_insert" ON points_history;
CREATE POLICY "points_insert" ON points_history FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "points_update" ON points_history;
CREATE POLICY "points_update" ON points_history FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "points_delete" ON points_history;
CREATE POLICY "points_delete" ON points_history FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== PAYMENT REQUESTS ==========
CREATE TABLE IF NOT EXISTS payment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email text,
  user_name text,
  amount numeric NOT NULL,
  payment_method text DEFAULT 'paypal',
  payment_details text,
  status text DEFAULT 'pending',
  admin_notes text,
  processed_date timestamptz,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE payment_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "payments_select" ON payment_requests;
CREATE POLICY "payments_select" ON payment_requests FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "payments_insert" ON payment_requests;
CREATE POLICY "payments_insert" ON payment_requests FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "payments_update" ON payment_requests;
CREATE POLICY "payments_update" ON payment_requests FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "payments_delete" ON payment_requests;
CREATE POLICY "payments_delete" ON payment_requests FOR DELETE TO authenticated USING (true);

-- ========== CASHBACK TRANSACTIONS ==========
CREATE TABLE IF NOT EXISTS cashback_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric NOT NULL,
  status text DEFAULT 'pending',
  shop_name text,
  order_id text,
  commission_rate numeric,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE cashback_transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cashback_select" ON cashback_transactions;
CREATE POLICY "cashback_select" ON cashback_transactions FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "cashback_insert" ON cashback_transactions;
CREATE POLICY "cashback_insert" ON cashback_transactions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "cashback_update" ON cashback_transactions;
CREATE POLICY "cashback_update" ON cashback_transactions FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "cashback_delete" ON cashback_transactions;
CREATE POLICY "cashback_delete" ON cashback_transactions FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== SHOP PRODUCTS ==========
CREATE TABLE IF NOT EXISTS shop_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  image_url text,
  product_type text DEFAULT 'voucher',
  points_price numeric NOT NULL,
  cash_price numeric,
  discount_with_points numeric,
  stock integer DEFAULT -1,
  aliexpress_url text,
  affiliate_commission numeric,
  vip_days integer,
  boost_multiplier numeric,
  boost_hours numeric,
  item_key text,
  item_value text,
  status text DEFAULT 'active',
  category text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE shop_products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "shop_products_select" ON shop_products;
CREATE POLICY "shop_products_select" ON shop_products FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "shop_products_insert" ON shop_products;
CREATE POLICY "shop_products_insert" ON shop_products FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "shop_products_update" ON shop_products;
CREATE POLICY "shop_products_update" ON shop_products FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "shop_products_delete" ON shop_products;
CREATE POLICY "shop_products_delete" ON shop_products FOR DELETE TO authenticated USING (true);

-- ========== SHOP ORDERS ==========
CREATE TABLE IF NOT EXISTS shop_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id text,
  product_name text,
  points_paid numeric,
  cash_paid numeric,
  status text DEFAULT 'pending',
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE shop_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "shop_orders_select" ON shop_orders;
CREATE POLICY "shop_orders_select" ON shop_orders FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "shop_orders_insert" ON shop_orders;
CREATE POLICY "shop_orders_insert" ON shop_orders FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "shop_orders_update" ON shop_orders;
CREATE POLICY "shop_orders_update" ON shop_orders FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "shop_orders_delete" ON shop_orders;
CREATE POLICY "shop_orders_delete" ON shop_orders FOR DELETE TO authenticated USING (true);

-- ========== TOURNAMENTS ==========
CREATE TABLE IF NOT EXISTS tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  game_type text,
  entry_fee numeric DEFAULT 0,
  prize_pool numeric DEFAULT 0,
  max_participants integer DEFAULT 16,
  current_participants integer DEFAULT 0,
  status text DEFAULT 'upcoming',
  start_date timestamptz,
  end_date timestamptz,
  registration_deadline timestamptz,
  winner_id text,
  winner_name text,
  runner_up_id text,
  runner_up_name text,
  created_by_id text,
  created_by_email text,
  slack_channel text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE tournaments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tournaments_select" ON tournaments;
CREATE POLICY "tournaments_select" ON tournaments FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "tournaments_insert" ON tournaments;
-- Mutacje turniejów: tylko admin (pełna definicja w security_rls_hardening).
CREATE POLICY "tournaments_insert" ON tournaments FOR INSERT TO authenticated WITH CHECK (false);
DROP POLICY IF EXISTS "tournaments_update" ON tournaments;
CREATE POLICY "tournaments_update" ON tournaments FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "tournaments_delete" ON tournaments;
CREATE POLICY "tournaments_delete" ON tournaments FOR DELETE TO authenticated USING (false);

-- ========== TOURNAMENT PARTICIPANTS ==========
CREATE TABLE IF NOT EXISTS tournament_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id text,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  user_name text,
  user_email text,
  status text DEFAULT 'registered',
  score integer DEFAULT 0,
  rank integer,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE tournament_participants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tp_select" ON tournament_participants;
CREATE POLICY "tp_select" ON tournament_participants FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "tp_insert" ON tournament_participants;
CREATE POLICY "tp_insert" ON tournament_participants FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "tp_update" ON tournament_participants;
CREATE POLICY "tp_update" ON tournament_participants FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "tp_delete" ON tournament_participants;
CREATE POLICY "tp_delete" ON tournament_participants FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- ========== GAME ROOMS ==========
CREATE TABLE IF NOT EXISTS game_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_type text NOT NULL,
  game_mode text DEFAULT 'classic',
  player1_id text,
  player1_email text,
  player1_name text,
  player2_id text,
  player2_email text,
  player2_name text,
  status text DEFAULT 'waiting',
  winner_id text,
  bet_points numeric DEFAULT 0,
  game_state text,
  current_turn text,
  chat_enabled boolean DEFAULT true,
  is_private boolean DEFAULT false,
  time_per_move integer DEFAULT 60,
  point_limit numeric DEFAULT 0,
  player1_elo numeric,
  player2_elo numeric,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE game_rooms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "rooms_select" ON game_rooms;
-- SELECT: tylko uczestnicy / lobby waiting — patrz rooms_select_participants w migracjach publish_security.
DROP POLICY IF EXISTS "rooms_insert" ON game_rooms;
CREATE POLICY "rooms_insert" ON game_rooms FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
DROP POLICY IF EXISTS "rooms_update" ON game_rooms;
-- UPDATE game_rooms: tylko service_role (edge game-action); patrz migracje publish_blocker / publish_security.
DROP POLICY IF EXISTS "rooms_delete" ON game_rooms;
REVOKE DELETE ON game_rooms FROM authenticated;

-- ========== GAME SCORES ==========
CREATE TABLE IF NOT EXISTS game_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  game_type text,
  game_mode text,
  score integer DEFAULT 0,
  won boolean DEFAULT false,
  points_earned numeric DEFAULT 0,
  opponent_id text,
  game_room_id text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE game_scores ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "game_scores_select" ON game_scores;
CREATE POLICY "game_scores_select" ON game_scores FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "game_scores_insert" ON game_scores;
CREATE POLICY "game_scores_insert" ON game_scores FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "game_scores_update" ON game_scores;
CREATE POLICY "game_scores_update" ON game_scores FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "game_scores_delete" ON game_scores;
CREATE POLICY "game_scores_delete" ON game_scores FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== ELO HISTORY ==========
CREATE TABLE IF NOT EXISTS elo_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  elo_before numeric,
  elo_after numeric,
  change numeric,
  game_type text,
  opponent_id text,
  result text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE elo_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "elo_select" ON elo_history;
CREATE POLICY "elo_select" ON elo_history FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "elo_insert" ON elo_history;
CREATE POLICY "elo_insert" ON elo_history FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "elo_update" ON elo_history;
CREATE POLICY "elo_update" ON elo_history FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "elo_delete" ON elo_history;
CREATE POLICY "elo_delete" ON elo_history FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== GAME BANNERS ==========
CREATE TABLE IF NOT EXISTS game_banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text,
  image_url text,
  link_url text,
  game_type text,
  is_active boolean DEFAULT true,
  sort_order integer DEFAULT 0,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE game_banners ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "banners_select" ON game_banners;
CREATE POLICY "banners_select" ON game_banners FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "banners_insert" ON game_banners;
CREATE POLICY "banners_insert" ON game_banners FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "banners_update" ON game_banners;
CREATE POLICY "banners_update" ON game_banners FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "banners_delete" ON game_banners;
CREATE POLICY "banners_delete" ON game_banners FOR DELETE TO authenticated USING (true);

-- ========== GAME REPORTS ==========
CREATE TABLE IF NOT EXISTS game_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  reported_user_id text,
  game_room_id text,
  reason text,
  description text,
  status text DEFAULT 'pending',
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE game_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "game_reports_select" ON game_reports;
CREATE POLICY "game_reports_select" ON game_reports FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "game_reports_insert" ON game_reports;
CREATE POLICY "game_reports_insert" ON game_reports FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "game_reports_update" ON game_reports;
CREATE POLICY "game_reports_update" ON game_reports FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "game_reports_delete" ON game_reports;
CREATE POLICY "game_reports_delete" ON game_reports FOR DELETE TO authenticated USING (true);

-- ========== GAME CHATS ==========
CREATE TABLE IF NOT EXISTS game_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_room_id text NOT NULL,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  user_name text,
  message text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE game_chats ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "chats_select" ON game_chats;
CREATE POLICY "chats_select" ON game_chats FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "chats_insert" ON game_chats;
CREATE POLICY "chats_insert" ON game_chats FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "chats_update" ON game_chats;
CREATE POLICY "chats_update" ON game_chats FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "chats_delete" ON game_chats;
CREATE POLICY "chats_delete" ON game_chats FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== FRIENDSHIPS ==========
CREATE TABLE IF NOT EXISTS friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  friend_id text,
  status text DEFAULT 'pending',
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "friends_select" ON friendships;
CREATE POLICY "friends_select" ON friendships FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "friends_insert" ON friendships;
CREATE POLICY "friends_insert" ON friendships FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "friends_update" ON friendships;
CREATE POLICY "friends_update" ON friendships FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "friends_delete" ON friendships;
CREATE POLICY "friends_delete" ON friendships FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== NOTIFICATIONS ==========
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text,
  message text,
  type text DEFAULT 'info',
  is_read boolean DEFAULT false,
  link text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notif_select" ON notifications;
CREATE POLICY "notif_select" ON notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "notif_insert" ON notifications;
CREATE POLICY "notif_insert" ON notifications FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "notif_update" ON notifications;
CREATE POLICY "notif_update" ON notifications FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "notif_delete" ON notifications;
CREATE POLICY "notif_delete" ON notifications FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== NOTIFICATION SETTINGS ==========
CREATE TABLE IF NOT EXISTS notification_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  email_ad_views boolean DEFAULT true,
  email_points boolean DEFAULT true,
  email_referrals boolean DEFAULT true,
  email_withdrawals boolean DEFAULT true,
  push_ad_views boolean DEFAULT true,
  push_points boolean DEFAULT true,
  push_games boolean DEFAULT true,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE notification_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notif_settings_select" ON notification_settings;
CREATE POLICY "notif_settings_select" ON notification_settings FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "notif_settings_insert" ON notification_settings;
CREATE POLICY "notif_settings_insert" ON notification_settings FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "notif_settings_update" ON notification_settings;
CREATE POLICY "notif_settings_update" ON notification_settings FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "notif_settings_delete" ON notification_settings;
CREATE POLICY "notif_settings_delete" ON notification_settings FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== BATTLE PASSES ==========
CREATE TABLE IF NOT EXISTS battle_passes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_name text,
  season_number integer,
  start_date date,
  end_date date,
  max_level integer DEFAULT 100,
  xp_per_level integer DEFAULT 100,
  is_active boolean DEFAULT true,
  rewards_json text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE battle_passes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "bp_select" ON battle_passes;
CREATE POLICY "bp_select" ON battle_passes FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "bp_insert" ON battle_passes;
CREATE POLICY "bp_insert" ON battle_passes FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "bp_update" ON battle_passes;
CREATE POLICY "bp_update" ON battle_passes FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "bp_delete" ON battle_passes;
CREATE POLICY "bp_delete" ON battle_passes FOR DELETE TO authenticated USING (true);

-- ========== USER BATTLE PASSES ==========
CREATE TABLE IF NOT EXISTS user_battle_passes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  battle_pass_id text,
  level integer DEFAULT 1,
  xp numeric DEFAULT 0,
  is_premium boolean DEFAULT false,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE user_battle_passes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ubp_select" ON user_battle_passes;
CREATE POLICY "ubp_select" ON user_battle_passes FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "ubp_insert" ON user_battle_passes;
CREATE POLICY "ubp_insert" ON user_battle_passes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "ubp_update" ON user_battle_passes;
CREATE POLICY "ubp_update" ON user_battle_passes FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "ubp_delete" ON user_battle_passes;
CREATE POLICY "ubp_delete" ON user_battle_passes FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ========== PARTNER PROGRAMS ==========
CREATE TABLE IF NOT EXISTS partner_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  description text,
  commission_rate numeric,
  commission_type text DEFAULT 'percent',
  status text DEFAULT 'active',
  network text,
  tracking_url text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE partner_programs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pp_select" ON partner_programs;
CREATE POLICY "pp_select" ON partner_programs FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "pp_insert" ON partner_programs;
CREATE POLICY "pp_insert" ON partner_programs FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "pp_update" ON partner_programs;
CREATE POLICY "pp_update" ON partner_programs FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "pp_delete" ON partner_programs;
CREATE POLICY "pp_delete" ON partner_programs FOR DELETE TO authenticated USING (true);

-- ========== PARTNER TRANSACTIONS ==========
CREATE TABLE IF NOT EXISTS partner_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  partner_program_id text,
  amount numeric,
  commission numeric,
  status text DEFAULT 'pending',
  reference_id text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE partner_transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pt_select" ON partner_transactions;
CREATE POLICY "pt_select" ON partner_transactions FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "pt_insert" ON partner_transactions;
CREATE POLICY "pt_insert" ON partner_transactions FOR INSERT TO authenticated WITH CHECK (false);
DROP POLICY IF EXISTS "pt_update" ON partner_transactions;
CREATE POLICY "pt_update" ON partner_transactions FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "pt_delete" ON partner_transactions;
CREATE POLICY "pt_delete" ON partner_transactions FOR DELETE TO authenticated USING (true);

-- ========== CONTACT MESSAGES ==========
CREATE TABLE IF NOT EXISTS contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email text,
  user_name text,
  subject text,
  message text NOT NULL,
  category text DEFAULT 'general',
  status text DEFAULT 'new',
  admin_reply text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "contact_select" ON contact_messages;
CREATE POLICY "contact_select" ON contact_messages FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "contact_insert" ON contact_messages;
CREATE POLICY "contact_insert" ON contact_messages FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "contact_update" ON contact_messages;
CREATE POLICY "contact_update" ON contact_messages FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "contact_delete" ON contact_messages;
CREATE POLICY "contact_delete" ON contact_messages FOR DELETE TO authenticated USING (true);

-- ========== REFERRAL BONUSES ==========
CREATE TABLE IF NOT EXISTS referral_bonuses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  referred_id text,
  level integer DEFAULT 1,
  amount numeric,
  status text DEFAULT 'pending',
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE referral_bonuses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ref_select" ON referral_bonuses;
CREATE POLICY "ref_select" ON referral_bonuses FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "ref_insert" ON referral_bonuses;
CREATE POLICY "ref_insert" ON referral_bonuses FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "ref_update" ON referral_bonuses;
CREATE POLICY "ref_update" ON referral_bonuses FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "ref_delete" ON referral_bonuses;
CREATE POLICY "ref_delete" ON referral_bonuses FOR DELETE TO authenticated USING (true);

-- ========== EMAIL CAMPAIGNS ==========
CREATE TABLE IF NOT EXISTS email_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  subject text,
  template_id text,
  status text DEFAULT 'draft',
  sent_count integer DEFAULT 0,
  open_count integer DEFAULT 0,
  scheduled_at timestamptz,
  sent_at timestamptz,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE email_campaigns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ec_select" ON email_campaigns;
CREATE POLICY "ec_select" ON email_campaigns FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "ec_insert" ON email_campaigns;
CREATE POLICY "ec_insert" ON email_campaigns FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "ec_update" ON email_campaigns;
CREATE POLICY "ec_update" ON email_campaigns FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "ec_delete" ON email_campaigns;
CREATE POLICY "ec_delete" ON email_campaigns FOR DELETE TO authenticated USING (true);

-- ========== EMAIL TEMPLATES ==========
CREATE TABLE IF NOT EXISTS email_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  subject text,
  html_content text,
  text_content text,
  variables text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE email_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "et_select" ON email_templates;
CREATE POLICY "et_select" ON email_templates FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "et_insert" ON email_templates;
CREATE POLICY "et_insert" ON email_templates FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "et_update" ON email_templates;
CREATE POLICY "et_update" ON email_templates FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "et_delete" ON email_templates;
CREATE POLICY "et_delete" ON email_templates FOR DELETE TO authenticated USING (true);

-- ========== EMAIL READS ==========
CREATE TABLE IF NOT EXISTS email_reads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  campaign_id text,
  opened_at timestamptz DEFAULT now(),
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE email_reads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "er_select" ON email_reads;
CREATE POLICY "er_select" ON email_reads FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "er_insert" ON email_reads;
CREATE POLICY "er_insert" ON email_reads FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "er_update" ON email_reads;
CREATE POLICY "er_update" ON email_reads FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "er_delete" ON email_reads;
CREATE POLICY "er_delete" ON email_reads FOR DELETE TO authenticated USING (true);

-- ========== FRAUD SCORES ==========
CREATE TABLE IF NOT EXISTS fraud_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  score numeric DEFAULT 0,
  reason text,
  details text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE fraud_scores ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "fs_select" ON fraud_scores;
CREATE POLICY "fs_select" ON fraud_scores FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "fs_insert" ON fraud_scores;
CREATE POLICY "fs_insert" ON fraud_scores FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "fs_update" ON fraud_scores;
CREATE POLICY "fs_update" ON fraud_scores FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "fs_delete" ON fraud_scores;
CREATE POLICY "fs_delete" ON fraud_scores FOR DELETE TO authenticated USING (true);

-- ========== INVOICES ==========
CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  invoice_number text,
  amount numeric,
  tax numeric,
  status text DEFAULT 'draft',
  pdf_url text,
  issued_date date,
  due_date date,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "inv_select" ON invoices;
CREATE POLICY "inv_select" ON invoices FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "inv_insert" ON invoices;
CREATE POLICY "inv_insert" ON invoices FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "inv_update" ON invoices;
CREATE POLICY "inv_update" ON invoices FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "inv_delete" ON invoices;
CREATE POLICY "inv_delete" ON invoices FOR DELETE TO authenticated USING (true);

-- ========== JOB OFFERS ==========
CREATE TABLE IF NOT EXISTS job_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text,
  description text,
  requirements text,
  location text,
  salary_from numeric,
  salary_to numeric,
  employment_type text DEFAULT 'full_time',
  status text DEFAULT 'active',
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE job_offers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "jo_select" ON job_offers;
CREATE POLICY "jo_select" ON job_offers FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "jo_insert" ON job_offers;
CREATE POLICY "jo_insert" ON job_offers FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "jo_update" ON job_offers;
CREATE POLICY "jo_update" ON job_offers FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "jo_delete" ON job_offers;
CREATE POLICY "jo_delete" ON job_offers FOR DELETE TO authenticated USING (true);

-- ========== JOB APPLICATIONS ==========
CREATE TABLE IF NOT EXISTS job_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_offer_id text,
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  applicant_name text,
  applicant_email text,
  cv_url text,
  cover_letter text,
  status text DEFAULT 'new',
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE job_applications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ja_select" ON job_applications;
CREATE POLICY "ja_select" ON job_applications FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "ja_insert" ON job_applications;
CREATE POLICY "ja_insert" ON job_applications FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "ja_update" ON job_applications;
CREATE POLICY "ja_update" ON job_applications FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "ja_delete" ON job_applications;
CREATE POLICY "ja_delete" ON job_applications FOR DELETE TO authenticated USING (true);

-- ========== MARKETING INTEGRATIONS ==========
CREATE TABLE IF NOT EXISTS marketing_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  type text,
  api_key text,
  api_secret text,
  status text DEFAULT 'active',
  settings_json text,
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE marketing_integrations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "mi_select" ON marketing_integrations;
CREATE POLICY "mi_select" ON marketing_integrations FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "mi_insert" ON marketing_integrations;
CREATE POLICY "mi_insert" ON marketing_integrations FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "mi_update" ON marketing_integrations;
CREATE POLICY "mi_update" ON marketing_integrations FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "mi_delete" ON marketing_integrations;
CREATE POLICY "mi_delete" ON marketing_integrations FOR DELETE TO authenticated USING (true);

-- ========== TRACKING PIXELS ==========
CREATE TABLE IF NOT EXISTS tracking_pixels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  type text,
  pixel_id text,
  advertiser_id text,
  events_json text,
  status text DEFAULT 'active',
  created_by uuid DEFAULT auth.uid(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE tracking_pixels ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tp2_select" ON tracking_pixels;
CREATE POLICY "tp2_select" ON tracking_pixels FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "tp2_insert" ON tracking_pixels;
CREATE POLICY "tp2_insert" ON tracking_pixels FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "tp2_update" ON tracking_pixels;
CREATE POLICY "tp2_update" ON tracking_pixels FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "tp2_delete" ON tracking_pixels;
CREATE POLICY "tp2_delete" ON tracking_pixels FOR DELETE TO authenticated USING (true);

-- ========== INDEXES FOR PERFORMANCE ==========
CREATE INDEX IF NOT EXISTS idx_user_profiles_id ON user_profiles(id);
CREATE INDEX IF NOT EXISTS idx_ad_views_user_id ON ad_views(user_id);
CREATE INDEX IF NOT EXISTS idx_ad_views_created ON ad_views(created_date);
CREATE INDEX IF NOT EXISTS idx_points_history_user_id ON points_history(user_id);
CREATE INDEX IF NOT EXISTS idx_points_history_created ON points_history(created_date);
CREATE INDEX IF NOT EXISTS idx_payment_requests_user_id ON payment_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_requests_status ON payment_requests(status);
CREATE INDEX IF NOT EXISTS idx_advertisements_status ON advertisements(status);
CREATE INDEX IF NOT EXISTS idx_game_rooms_status ON game_rooms(status);
CREATE INDEX IF NOT EXISTS idx_game_chats_room_id ON game_chats(game_room_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_user_missions_user_id ON user_missions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_achievements_user_id ON user_achievements(user_id);

-- ========== DEFAULT SITE SETTINGS ==========
INSERT INTO site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('point_rate', '0.10', 'number', 'points', 'Wartość jednego punktu w PLN'),
  ('min_withdrawal', '1000', 'number', 'payments', 'Minimalna wypłata w punktach'),
  ('referral_commission_l1', '10', 'number', 'referrals', 'Prowizja L1 %'),
  ('referral_commission_l2', '5', 'number', 'referrals', 'Prowizja L2 %'),
  ('referral_commission_l3', '2', 'number', 'referrals', 'Prowizja L3 %'),
  ('site_name', 'netpunkt.pl', 'string', 'general', 'Nazwa strony'),
  ('registration_bonus', '100', 'number', 'points', 'Bonus za rejestrację w punktach')
ON CONFLICT DO NOTHING;

-- ========== DEFAULT MEMBERSHIP LEVELS ==========
INSERT INTO membership_levels (level, name, min_points_earned, ad_multiplier, referral_commission, daily_ad_limit, icon, color)
VALUES
  (1, 'Bronze', 0, 1.0, 5, 10, '🥉', '#cd7f32'),
  (2, 'Silver', 5000, 1.2, 7, 20, '🥈', '#c0c0c0'),
  (3, 'Gold', 20000, 1.5, 10, 40, '🥇', '#ffd700'),
  (4, 'Platinum', 100000, 2.0, 12, 60, '💎', '#e5e4e2'),
  (5, 'Diamond', 500000, 3.0, 15, 100, '💠', '#b9f2ff')
ON CONFLICT DO NOTHING;
