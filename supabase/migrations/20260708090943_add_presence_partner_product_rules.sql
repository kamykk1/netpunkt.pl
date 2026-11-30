
-- ── 1. User presence (online counter) ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_presence (
  user_id      UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE user_presence ENABLE ROW LEVEL SECURITY;

CREATE POLICY "presence_upsert_own" ON user_presence FOR ALL
  TO authenticated
  USING  (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "presence_read_all" ON user_presence FOR SELECT
  TO authenticated
  USING (true);

-- ── 2. Partner product rules ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS partner_product_rules (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_slug   TEXT NOT NULL DEFAULT 'systempartnerski',
  action_type    TEXT NOT NULL,
  action_label   TEXT NOT NULL,
  points_awarded INTEGER NOT NULL DEFAULT 100,
  min_value_pln  INTEGER DEFAULT 0,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ DEFAULT now(),
  updated_at     TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE partner_product_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rules_admin_all" ON partner_product_rules FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid() AND is_moderator = true
    )
  );

CREATE POLICY "rules_read_active" ON partner_product_rules FOR SELECT
  TO authenticated
  USING (is_active = true);

-- Seed default product rules for systempartnerski
INSERT INTO partner_product_rules (partner_slug, action_type, action_label, points_awarded, min_value_pln) VALUES
  ('systempartnerski', 'loan',        'Kredyt gotówkowy',     500,  1000),
  ('systempartnerski', 'credit_card', 'Karta kredytowa',      300,     0),
  ('systempartnerski', 'account',     'Konto bankowe',        200,     0),
  ('systempartnerski', 'insurance',   'Ubezpieczenie',        150,     0),
  ('systempartnerski', 'mortgage',    'Kredyt hipoteczny',   1000, 50000),
  ('systempartnerski', 'investment',  'Lokata / inwestycja',  250,  1000);

-- ── 3. Extra columns on partner_transactions ───────────────────────────────
ALTER TABLE partner_transactions
  ADD COLUMN IF NOT EXISTS external_order_id TEXT,
  ADD COLUMN IF NOT EXISTS click_id          TEXT,
  ADD COLUMN IF NOT EXISTS value_pln         NUMERIC(10,2);
