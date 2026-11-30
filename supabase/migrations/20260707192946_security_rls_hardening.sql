-- ============================================================
-- SECURITY HARDENING MIGRATION (fixed column names)
-- ============================================================

-- ── 1. Admin helper function ──
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT COALESCE(
    (SELECT is_moderator FROM public.user_profiles WHERE id = auth.uid()),
    false
  );
$$;

-- ── 2. user_profiles: admin can read all rows ──
DROP POLICY IF EXISTS "users_select_own" ON user_profiles;
DROP POLICY IF EXISTS "users_select_all_admin" ON user_profiles;
CREATE POLICY "users_select_own" ON user_profiles FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin());

-- Trigger: block privilege escalation and direct balance increase
CREATE OR REPLACE FUNCTION public.guard_user_profile_fields()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF NEW.is_moderator IS DISTINCT FROM OLD.is_moderator THEN
      RAISE EXCEPTION 'Privilege escalation is not allowed.';
    END IF;
    IF NEW.is_advertiser IS DISTINCT FROM OLD.is_advertiser THEN
      RAISE EXCEPTION 'Role modification requires admin privileges.';
    END IF;
    IF NEW.points_balance > OLD.points_balance THEN
      RAISE EXCEPTION 'Direct balance increase is not allowed. Use authorized operations.';
    END IF;
    IF NEW.total_points_earned IS DISTINCT FROM OLD.total_points_earned THEN
      RAISE EXCEPTION 'Direct modification of total_points_earned is not allowed.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_user_profile_security ON user_profiles;
CREATE TRIGGER enforce_user_profile_security
  BEFORE UPDATE ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_profile_fields();

-- ── 3. payment_requests ──
DROP POLICY IF EXISTS "payments_select" ON payment_requests;
DROP POLICY IF EXISTS "payments_insert" ON payment_requests;
DROP POLICY IF EXISTS "payments_update" ON payment_requests;
DROP POLICY IF EXISTS "payments_delete" ON payment_requests;
CREATE POLICY "payments_select" ON payment_requests FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "payments_insert" ON payment_requests FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "payments_update" ON payment_requests FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "payments_delete" ON payment_requests FOR DELETE TO authenticated
  USING (public.is_admin());

-- ── 4. marketing_integrations ──
DROP POLICY IF EXISTS "mi_select" ON marketing_integrations;
DROP POLICY IF EXISTS "mi_insert" ON marketing_integrations;
DROP POLICY IF EXISTS "mi_update" ON marketing_integrations;
DROP POLICY IF EXISTS "mi_delete" ON marketing_integrations;
CREATE POLICY "mi_select" ON marketing_integrations FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "mi_insert" ON marketing_integrations FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "mi_update" ON marketing_integrations FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "mi_delete" ON marketing_integrations FOR DELETE TO authenticated USING (public.is_admin());

-- ── 5. fraud_scores ──
DROP POLICY IF EXISTS "fs_select" ON fraud_scores;
DROP POLICY IF EXISTS "fs_insert" ON fraud_scores;
DROP POLICY IF EXISTS "fs_update" ON fraud_scores;
DROP POLICY IF EXISTS "fs_delete" ON fraud_scores;
CREATE POLICY "fs_select" ON fraud_scores FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "fs_insert" ON fraud_scores FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "fs_update" ON fraud_scores FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "fs_delete" ON fraud_scores FOR DELETE TO authenticated USING (public.is_admin());

-- ── 6. Catalog tables: SELECT open, writes admin-only ──
DROP POLICY IF EXISTS "settings_insert" ON site_settings;
DROP POLICY IF EXISTS "settings_update" ON site_settings;
DROP POLICY IF EXISTS "settings_delete" ON site_settings;
CREATE POLICY "settings_insert" ON site_settings FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "settings_update" ON site_settings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "settings_delete" ON site_settings FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "levels_insert" ON membership_levels;
DROP POLICY IF EXISTS "levels_update" ON membership_levels;
DROP POLICY IF EXISTS "levels_delete" ON membership_levels;
CREATE POLICY "levels_insert" ON membership_levels FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "levels_update" ON membership_levels FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "levels_delete" ON membership_levels FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "achievements_insert" ON achievements;
DROP POLICY IF EXISTS "achievements_update" ON achievements;
DROP POLICY IF EXISTS "achievements_delete" ON achievements;
CREATE POLICY "achievements_insert" ON achievements FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "achievements_update" ON achievements FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "achievements_delete" ON achievements FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "shop_products_insert" ON shop_products;
DROP POLICY IF EXISTS "shop_products_update" ON shop_products;
DROP POLICY IF EXISTS "shop_products_delete" ON shop_products;
CREATE POLICY "shop_products_insert" ON shop_products FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "shop_products_update" ON shop_products FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "shop_products_delete" ON shop_products FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "missions_insert" ON missions;
DROP POLICY IF EXISTS "missions_update" ON missions;
DROP POLICY IF EXISTS "missions_delete" ON missions;
CREATE POLICY "missions_insert" ON missions FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "missions_update" ON missions FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "missions_delete" ON missions FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "bp_insert" ON battle_passes;
DROP POLICY IF EXISTS "bp_update" ON battle_passes;
DROP POLICY IF EXISTS "bp_delete" ON battle_passes;
CREATE POLICY "bp_insert" ON battle_passes FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "bp_update" ON battle_passes FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "bp_delete" ON battle_passes FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "tournaments_insert" ON tournaments;
DROP POLICY IF EXISTS "tournaments_update" ON tournaments;
DROP POLICY IF EXISTS "tournaments_delete" ON tournaments;
CREATE POLICY "tournaments_insert" ON tournaments FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "tournaments_update" ON tournaments FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "tournaments_delete" ON tournaments FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "pp_insert" ON partner_programs;
DROP POLICY IF EXISTS "pp_update" ON partner_programs;
DROP POLICY IF EXISTS "pp_delete" ON partner_programs;
CREATE POLICY "pp_insert" ON partner_programs FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "pp_update" ON partner_programs FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "pp_delete" ON partner_programs FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "ec_insert" ON email_campaigns;
DROP POLICY IF EXISTS "ec_update" ON email_campaigns;
DROP POLICY IF EXISTS "ec_delete" ON email_campaigns;
CREATE POLICY "ec_insert" ON email_campaigns FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "ec_update" ON email_campaigns FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "ec_delete" ON email_campaigns FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "et_insert" ON email_templates;
DROP POLICY IF EXISTS "et_update" ON email_templates;
DROP POLICY IF EXISTS "et_delete" ON email_templates;
CREATE POLICY "et_insert" ON email_templates FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "et_update" ON email_templates FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "et_delete" ON email_templates FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "inv_select" ON invoices;
DROP POLICY IF EXISTS "inv_insert" ON invoices;
DROP POLICY IF EXISTS "inv_update" ON invoices;
DROP POLICY IF EXISTS "inv_delete" ON invoices;
CREATE POLICY "inv_select" ON invoices FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "inv_insert" ON invoices FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "inv_update" ON invoices FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "inv_delete" ON invoices FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "jo_insert" ON job_offers;
DROP POLICY IF EXISTS "jo_update" ON job_offers;
DROP POLICY IF EXISTS "jo_delete" ON job_offers;
CREATE POLICY "jo_insert" ON job_offers FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "jo_update" ON job_offers FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "jo_delete" ON job_offers FOR DELETE TO authenticated USING (public.is_admin());

-- ── 7. Advertiser-owned tables ──
DROP POLICY IF EXISTS "ads_insert" ON advertisements;
DROP POLICY IF EXISTS "ads_update" ON advertisements;
DROP POLICY IF EXISTS "ads_delete" ON advertisements;
CREATE POLICY "ads_insert" ON advertisements FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = advertiser_id OR public.is_admin());
CREATE POLICY "ads_update" ON advertisements FOR UPDATE TO authenticated
  USING (auth.uid()::text = advertiser_id OR public.is_admin())
  WITH CHECK (auth.uid()::text = advertiser_id OR public.is_admin());
CREATE POLICY "ads_delete" ON advertisements FOR DELETE TO authenticated
  USING (auth.uid()::text = advertiser_id OR public.is_admin());

DROP POLICY IF EXISTS "campaigns_select" ON advertiser_campaigns;
DROP POLICY IF EXISTS "campaigns_insert" ON advertiser_campaigns;
DROP POLICY IF EXISTS "campaigns_update" ON advertiser_campaigns;
DROP POLICY IF EXISTS "campaigns_delete" ON advertiser_campaigns;
CREATE POLICY "campaigns_select" ON advertiser_campaigns FOR SELECT TO authenticated
  USING (auth.uid()::text = advertiser_id OR public.is_admin());
CREATE POLICY "campaigns_insert" ON advertiser_campaigns FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = advertiser_id OR public.is_admin());
CREATE POLICY "campaigns_update" ON advertiser_campaigns FOR UPDATE TO authenticated
  USING (auth.uid()::text = advertiser_id OR public.is_admin())
  WITH CHECK (auth.uid()::text = advertiser_id OR public.is_admin());
CREATE POLICY "campaigns_delete" ON advertiser_campaigns FOR DELETE TO authenticated
  USING (auth.uid()::text = advertiser_id OR public.is_admin());

DROP POLICY IF EXISTS "tp2_select" ON tracking_pixels;
DROP POLICY IF EXISTS "tp2_insert" ON tracking_pixels;
DROP POLICY IF EXISTS "tp2_update" ON tracking_pixels;
DROP POLICY IF EXISTS "tp2_delete" ON tracking_pixels;
CREATE POLICY "tp2_select" ON tracking_pixels FOR SELECT TO authenticated
  USING (auth.uid()::text = advertiser_id OR public.is_admin());
CREATE POLICY "tp2_insert" ON tracking_pixels FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = advertiser_id OR public.is_admin());
CREATE POLICY "tp2_update" ON tracking_pixels FOR UPDATE TO authenticated
  USING (auth.uid()::text = advertiser_id OR public.is_admin())
  WITH CHECK (auth.uid()::text = advertiser_id OR public.is_admin());
CREATE POLICY "tp2_delete" ON tracking_pixels FOR DELETE TO authenticated
  USING (auth.uid()::text = advertiser_id OR public.is_admin());

-- ── 8. User-centric tables ──
DROP POLICY IF EXISTS "contact_select" ON contact_messages;
DROP POLICY IF EXISTS "contact_insert" ON contact_messages;
DROP POLICY IF EXISTS "contact_update" ON contact_messages;
DROP POLICY IF EXISTS "contact_delete" ON contact_messages;
CREATE POLICY "contact_select" ON contact_messages FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "contact_insert" ON contact_messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id OR user_id IS NULL);
CREATE POLICY "contact_update" ON contact_messages FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "contact_delete" ON contact_messages FOR DELETE TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "ref_select" ON referral_bonuses;
DROP POLICY IF EXISTS "ref_insert" ON referral_bonuses;
DROP POLICY IF EXISTS "ref_update" ON referral_bonuses;
DROP POLICY IF EXISTS "ref_delete" ON referral_bonuses;
CREATE POLICY "ref_select" ON referral_bonuses FOR SELECT TO authenticated
  USING (auth.uid() = referrer_id OR auth.uid()::text = referred_id OR public.is_admin());
CREATE POLICY "ref_insert" ON referral_bonuses FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = referrer_id OR public.is_admin());
CREATE POLICY "ref_update" ON referral_bonuses FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "ref_delete" ON referral_bonuses FOR DELETE TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "pt_select" ON partner_transactions;
DROP POLICY IF EXISTS "pt_insert" ON partner_transactions;
DROP POLICY IF EXISTS "pt_update" ON partner_transactions;
DROP POLICY IF EXISTS "pt_delete" ON partner_transactions;
CREATE POLICY "pt_select" ON partner_transactions FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "pt_insert" ON partner_transactions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "pt_update" ON partner_transactions FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "pt_delete" ON partner_transactions FOR DELETE TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "shop_orders_select" ON shop_orders;
DROP POLICY IF EXISTS "shop_orders_insert" ON shop_orders;
DROP POLICY IF EXISTS "shop_orders_update" ON shop_orders;
DROP POLICY IF EXISTS "shop_orders_delete" ON shop_orders;
CREATE POLICY "shop_orders_select" ON shop_orders FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "shop_orders_insert" ON shop_orders FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "shop_orders_update" ON shop_orders FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "shop_orders_delete" ON shop_orders FOR DELETE TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "tp_update" ON tournament_participants;
DROP POLICY IF EXISTS "tp_delete" ON tournament_participants;
CREATE POLICY "tp_update" ON tournament_participants FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "tp_delete" ON tournament_participants FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "rooms_insert" ON game_rooms;
DROP POLICY IF EXISTS "rooms_update" ON game_rooms;
DROP POLICY IF EXISTS "rooms_delete" ON game_rooms;
CREATE POLICY "rooms_insert" ON game_rooms FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);
CREATE POLICY "rooms_update" ON game_rooms FOR UPDATE TO authenticated
  USING (auth.uid() = created_by OR auth.uid()::text = player1_id OR auth.uid()::text = player2_id OR public.is_admin())
  WITH CHECK (auth.uid() = created_by OR auth.uid()::text = player1_id OR auth.uid()::text = player2_id OR public.is_admin());
CREATE POLICY "rooms_delete" ON game_rooms FOR DELETE TO authenticated
  USING (auth.uid() = created_by OR public.is_admin());

DROP POLICY IF EXISTS "game_reports_select" ON game_reports;
DROP POLICY IF EXISTS "game_reports_insert" ON game_reports;
DROP POLICY IF EXISTS "game_reports_update" ON game_reports;
DROP POLICY IF EXISTS "game_reports_delete" ON game_reports;
CREATE POLICY "game_reports_select" ON game_reports FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "game_reports_insert" ON game_reports FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "game_reports_update" ON game_reports FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "game_reports_delete" ON game_reports FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "ad_reports_select" ON ad_reports;
DROP POLICY IF EXISTS "ad_reports_update" ON ad_reports;
DROP POLICY IF EXISTS "ad_reports_delete" ON ad_reports;
CREATE POLICY "ad_reports_select" ON ad_reports FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "ad_reports_update" ON ad_reports FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "ad_reports_delete" ON ad_reports FOR DELETE TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "points_select" ON points_history;
DROP POLICY IF EXISTS "points_update" ON points_history;
DROP POLICY IF EXISTS "points_delete" ON points_history;
CREATE POLICY "points_select" ON points_history FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "points_update" ON points_history FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "points_delete" ON points_history FOR DELETE TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "notif_insert" ON notifications;
CREATE POLICY "notif_insert" ON notifications FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "er_select" ON email_reads;
DROP POLICY IF EXISTS "er_insert" ON email_reads;
DROP POLICY IF EXISTS "er_update" ON email_reads;
DROP POLICY IF EXISTS "er_delete" ON email_reads;
CREATE POLICY "er_select" ON email_reads FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "er_insert" ON email_reads FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "er_update" ON email_reads FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "er_delete" ON email_reads FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "ja_select" ON job_applications;
DROP POLICY IF EXISTS "ja_insert" ON job_applications;
DROP POLICY IF EXISTS "ja_update" ON job_applications;
DROP POLICY IF EXISTS "ja_delete" ON job_applications;
CREATE POLICY "ja_select" ON job_applications FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "ja_insert" ON job_applications FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "ja_update" ON job_applications FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "ja_delete" ON job_applications FOR DELETE TO authenticated USING (public.is_admin());
