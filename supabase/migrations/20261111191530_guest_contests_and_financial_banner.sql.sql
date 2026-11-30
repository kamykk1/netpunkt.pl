-- Guests can browse active contests and winners (read-only public data)
GRANT SELECT ON contests TO anon;
GRANT SELECT ON contest_winners TO anon;

CREATE POLICY "contests_read_public" ON contests
  FOR SELECT TO anon USING (true);

CREATE POLICY "contest_winners_read_public" ON contest_winners
  FOR SELECT TO anon USING (true);

-- Guests need to see active partner offers on the Financial Center page
GRANT SELECT ON partner_product_rules TO anon;
GRANT SELECT ON partner_programs TO anon;

CREATE POLICY "rules_read_public_active" ON partner_product_rules
  FOR SELECT TO anon USING (is_active = true);

CREATE POLICY "programs_read_public" ON partner_programs
  FOR SELECT TO anon USING (true);

-- Admin toggle for the neon "SPRAWDŹ AKTUALNE KONKURSY" banner
INSERT INTO site_settings (setting_key, setting_value)
VALUES ('financial_contests_banner_enabled', 'true')
ON CONFLICT (setting_key) DO NOTHING;