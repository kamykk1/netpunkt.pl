/*
  # Security hardening — revoke excessive privileges
*/

-- ── 1. Revoke EXECUTE on SECURITY DEFINER functions from anon/PUBLIC ────────
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_referral_code() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_get_partner_credentials(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_award_points(uuid, numeric, text, uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.award_points_for_user(uuid, numeric, text, text, text) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.withdraw_points_for_user(uuid, numeric, text) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.award_referral_bonus(uuid, numeric, text) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.check_and_record_fraud(text, text) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.draw_contest_winner(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.generate_random_login(integer) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_campaign_recipients(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.award_points(numeric, text, text, text) FROM anon, PUBLIC;

-- Revoke from authenticated on internal functions (should only be called via edge functions)
REVOKE EXECUTE ON FUNCTION public.award_points_for_user(uuid, numeric, text, text, text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.withdraw_points_for_user(uuid, numeric, text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.award_referral_bonus(uuid, numeric, text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.check_and_record_fraud(text, text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.draw_contest_winner(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.generate_random_login(integer) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.get_campaign_recipients(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.award_points(numeric, text, text, text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_award_points(uuid, numeric, text, uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_get_partner_credentials(uuid) FROM authenticated;

-- ── 2. Revoke ALL anon grants on sensitive tables ──────────────────────────
REVOKE ALL ON public.ad_reports FROM anon;
REVOKE ALL ON public.ad_views FROM anon;
REVOKE ALL ON public.achievements FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.advertiser_campaigns FROM anon;
REVOKE ALL ON public.antifraud_events FROM anon;
REVOKE ALL ON public.cashback_transactions FROM anon;
REVOKE ALL ON public.contest_participants FROM anon;
REVOKE ALL ON public.contest_winners FROM anon;
REVOKE ALL ON public.elo_history FROM anon;
REVOKE ALL ON public.email_campaigns FROM anon;
REVOKE ALL ON public.email_reads FROM anon;
REVOKE ALL ON public.email_templates FROM anon;
REVOKE ALL ON public.fraud_scores FROM anon;
REVOKE ALL ON public.friendships FROM anon;
REVOKE ALL ON public.game_banners FROM anon;
REVOKE ALL ON public.game_chats FROM anon;
REVOKE ALL ON public.game_reports FROM anon;
REVOKE ALL ON public.game_rooms FROM anon;
REVOKE ALL ON public.game_scores FROM anon;
REVOKE ALL ON public.invoices FROM anon;
REVOKE ALL ON public.job_applications FROM anon;
REVOKE ALL ON public.job_offers FROM anon;
REVOKE ALL ON public.marketing_integrations FROM anon;
REVOKE ALL ON public.notification_settings FROM anon;
REVOKE ALL ON public.notifications FROM anon;
REVOKE ALL ON public.paid_shop_orders FROM anon;
REVOKE ALL ON public.partner_transactions FROM anon;
REVOKE ALL ON public.payment_requests FROM anon;
REVOKE ALL ON public.points_history FROM anon;
REVOKE ALL ON public.referral_bonuses FROM anon;
REVOKE ALL ON public.shop_orders FROM anon;
REVOKE ALL ON public.tracking_pixels FROM anon;
REVOKE ALL ON public.tournament_participants FROM anon;
REVOKE ALL ON public.user_achievements FROM anon;
REVOKE ALL ON public.user_battle_passes FROM anon;
REVOKE ALL ON public.user_device_fingerprints FROM anon;
REVOKE ALL ON public.user_missions FROM anon;
REVOKE ALL ON public.user_presence FROM anon;
REVOKE ALL ON public.user_profiles FROM anon;
REVOKE ALL ON public.withdrawal_holds FROM anon;

-- Revoke write grants from anon on tables that only need SELECT
REVOKE INSERT, UPDATE, DELETE ON public.advertisements FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.battle_passes FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.contests FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.missions FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.tournaments FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.membership_levels FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.reward_limits FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.shop_categories FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.shop_products FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.paid_shop_products FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.partner_programs FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.partner_product_rules FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.site_settings FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.achievements FROM anon;
REVOKE UPDATE, DELETE ON public.contact_messages FROM anon;

-- ── 3. Grant anon SELECT back on tables that need public read access ────────
GRANT SELECT ON public.advertisements TO anon;
GRANT SELECT ON public.achievements TO anon;
GRANT SELECT ON public.battle_passes TO anon;
GRANT SELECT ON public.contests TO anon;
GRANT SELECT ON public.missions TO anon;
GRANT SELECT ON public.tournaments TO anon;
GRANT SELECT ON public.membership_levels TO anon;
GRANT SELECT ON public.reward_limits TO anon;
GRANT SELECT ON public.shop_categories TO anon;
GRANT SELECT ON public.shop_products TO anon;
GRANT SELECT ON public.paid_shop_products TO anon;
-- partner_programs: brak SELECT dla anon (sekrety postback) — tylko partner_programs_catalog.
GRANT SELECT ON public.partner_product_rules TO anon;
GRANT SELECT ON public.site_settings TO anon;
GRANT INSERT ON public.contact_messages TO anon;
