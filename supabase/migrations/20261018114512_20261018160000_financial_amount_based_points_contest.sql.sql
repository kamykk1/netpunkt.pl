/*
# Automatyczne naliczanie punktów za produkty finansowe + konkurs na najwyższą pożyczkę

## Nowe tabele
### financial_point_rules — reguły naliczania punktów zależne od kwoty produktu
### loan_leaderboard (view) — ranking najwyższych potwierdzonych pożyczek

## Modyfikowane tabele
### partner_transactions: +amount_pln, +product_type, +points_awarded
### contests: +contest_type (lottery | highest_loan)

## Funkcje SECURITY DEFINER
### calculate_financial_points(product_type, amount_pln) → integer
### award_confirmed_transaction_points(transaction_id) → integer (idempotentna, trigger na UPDATE status)
### determine_highest_loan_winner(contest_id) → table

## Bezpieczeństwo
- RLS: SELECT dla authenticated, admin-only CRUD (is_admin())
- Trigger automatycznie nalicza punkty gdy status → confirmed/paid
*/

CREATE TABLE IF NOT EXISTS financial_point_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_type text NOT NULL,
  label text,
  base_points integer NOT NULL DEFAULT 0,
  amount_threshold_pln numeric NOT NULL DEFAULT 0,
  points_per_threshold integer NOT NULL DEFAULT 0,
  threshold_step_pln numeric NOT NULL DEFAULT 500,
  max_bonus_points integer,
  min_amount_pln numeric,
  is_active boolean NOT NULL DEFAULT true,
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE financial_point_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "fpr_select" ON financial_point_rules;
CREATE POLICY "fpr_select" ON financial_point_rules FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "fpr_insert" ON financial_point_rules;
CREATE POLICY "fpr_insert" ON financial_point_rules FOR INSERT TO authenticated WITH CHECK (is_admin());

DROP POLICY IF EXISTS "fpr_update" ON financial_point_rules;
CREATE POLICY "fpr_update" ON financial_point_rules FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "fpr_delete" ON financial_point_rules;
CREATE POLICY "fpr_delete" ON financial_point_rules FOR DELETE TO authenticated USING (is_admin());

CREATE UNIQUE INDEX IF NOT EXISTS idx_fpr_product_type_unique ON financial_point_rules (product_type) WHERE is_active = true;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'partner_transactions' AND column_name = 'amount_pln') THEN
    ALTER TABLE partner_transactions ADD COLUMN amount_pln numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'partner_transactions' AND column_name = 'product_type') THEN
    ALTER TABLE partner_transactions ADD COLUMN product_type text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'partner_transactions' AND column_name = 'points_awarded') THEN
    ALTER TABLE partner_transactions ADD COLUMN points_awarded numeric;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_pt_amount_pln ON partner_transactions(amount_pln);
CREATE INDEX IF NOT EXISTS idx_pt_product_type ON partner_transactions(product_type);
CREATE INDEX IF NOT EXISTS idx_pt_status_amount ON partner_transactions(status, amount_pln DESC);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'contests' AND column_name = 'contest_type') THEN
    ALTER TABLE contests ADD COLUMN contest_type text DEFAULT 'lottery';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION calculate_financial_points(p_product_type text, p_amount_pln numeric)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  rule record; v_amount numeric; v_bonus integer; v_total integer;
BEGIN
  SELECT * INTO rule FROM financial_point_rules WHERE product_type = p_product_type AND is_active = true LIMIT 1;
  IF NOT FOUND THEN RETURN 0; END IF;
  v_amount := COALESCE(p_amount_pln, 0);
  IF rule.min_amount_pln IS NOT NULL AND v_amount < rule.min_amount_pln THEN RETURN 0; END IF;
  v_total := rule.base_points;
  IF rule.points_per_threshold > 0 AND rule.threshold_step_pln > 0 AND v_amount > rule.amount_threshold_pln THEN
    v_bonus := FLOOR((v_amount - rule.amount_threshold_pln) / rule.threshold_step_pln) * rule.points_per_threshold;
    IF rule.max_bonus_points IS NOT NULL AND v_bonus > rule.max_bonus_points THEN v_bonus := rule.max_bonus_points; END IF;
    v_total := v_total + v_bonus;
  END IF;
  RETURN v_total;
END;
$$;

CREATE OR REPLACE FUNCTION award_confirmed_transaction_points(p_transaction_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  tx record; v_points integer; v_user_id uuid;
BEGIN
  SELECT * INTO tx FROM partner_transactions WHERE id = p_transaction_id;
  IF NOT FOUND THEN RETURN 0; END IF;
  IF tx.points_awarded IS NOT NULL THEN RETURN tx.points_awarded; END IF;
  IF tx.status NOT IN ('confirmed', 'paid') THEN RETURN 0; END IF;
  v_user_id := tx.user_id;
  IF v_user_id IS NULL THEN RETURN 0; END IF;
  v_points := calculate_financial_points(tx.product_type, tx.amount_pln);
  IF v_points = 0 AND tx.points_earned IS NOT NULL AND tx.points_earned > 0 THEN v_points := tx.points_earned; END IF;
  IF v_points > 0 THEN
    UPDATE user_profiles SET points_balance = points_balance + v_points, total_points_earned = COALESCE(total_points_earned, 0) + v_points, updated_date = now() WHERE id = v_user_id;
    INSERT INTO points_history (user_id, points_amount, transaction_type, description, reference_id, reference_type)
    VALUES (v_user_id, v_points, 'earn', CONCAT('Produkt finansowy: ', COALESCE(tx.product_type, tx.action_type, 'partner'), ' — ', COALESCE(tx.amount_pln, 0), ' zł'), p_transaction_id::text, 'partner_transaction');
    UPDATE partner_transactions SET points_awarded = v_points, updated_date = now() WHERE id = p_transaction_id;
  END IF;
  RETURN v_points;
END;
$$;

CREATE OR REPLACE FUNCTION trigger_award_points_on_confirm()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (NEW.status IN ('confirmed', 'paid') AND (OLD.status IS DISTINCT FROM NEW.status)) THEN
    PERFORM award_confirmed_transaction_points(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_award_points_on_confirm ON partner_transactions;
CREATE TRIGGER trg_award_points_on_confirm AFTER UPDATE OF status ON partner_transactions FOR EACH ROW EXECUTE FUNCTION trigger_award_points_on_confirm();

INSERT INTO financial_point_rules (product_type, label, base_points, amount_threshold_pln, points_per_threshold, threshold_step_pln, max_bonus_points, min_amount_pln)
VALUES
  ('loan', 'Pożyczka', 200, 1000, 350, 500, 5000, 500),
  ('mortgage', 'Kredyt hipoteczny', 1000, 50000, 500, 5000, 20000, 10000),
  ('lokata', 'Lokata', 250, 5000, 100, 5000, 2000, 1000),
  ('credit_card', 'Karta kredytowa', 300, 0, 0, 500, 500, 0),
  ('account', 'Konto bankowe', 200, 0, 0, 500, 200, 0),
  ('insurance', 'Ubezpieczenie', 250, 0, 0, 500, 500, 0),
  ('investment', 'Inwestycja', 250, 5000, 100, 5000, 3000, 1000),
  ('signup', 'Rejestracja', 100, 0, 0, 500, 100, 0),
  ('sale', 'Zakup (cashback)', 400, 0, 0, 500, 1000, 0),
  ('lead', 'Lead', 150, 0, 0, 500, 300, 0),
  ('other', 'Inne', 100, 0, 0, 500, 500, 0)
ON CONFLICT (product_type) WHERE is_active = true DO NOTHING;

CREATE OR REPLACE VIEW loan_leaderboard AS
SELECT
  pt.user_id,
  up.display_name,
  au.email,
  MAX(pt.amount_pln) AS highest_loan,
  SUM(pt.amount_pln) AS total_loans,
  COUNT(*) AS loan_count,
  MAX(pt.created_date) AS latest_loan_date
FROM partner_transactions pt
JOIN user_profiles up ON up.id = pt.user_id
LEFT JOIN auth.users au ON au.id = pt.user_id
WHERE pt.status IN ('confirmed', 'paid')
  AND pt.amount_pln IS NOT NULL AND pt.amount_pln > 0
  AND pt.product_type IN ('loan', 'mortgage')
GROUP BY pt.user_id, up.display_name, au.email
ORDER BY highest_loan DESC;

CREATE OR REPLACE FUNCTION determine_highest_loan_winner(p_contest_id uuid)
RETURNS TABLE(user_id uuid, display_name text, email text, highest_loan numeric)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_contest record; v_start_date timestamptz;
BEGIN
  SELECT * INTO v_contest FROM contests WHERE id = p_contest_id;
  IF NOT FOUND THEN RETURN; END IF;
  v_start_date := v_contest.created_date;
  RETURN QUERY
  SELECT ll.user_id, ll.display_name, ll.email, ll.highest_loan
  FROM loan_leaderboard ll
  WHERE ll.latest_loan_date >= v_start_date
    AND (v_contest.end_date IS NULL OR ll.latest_loan_date <= v_contest.end_date)
  ORDER BY ll.highest_loan DESC LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION calculate_financial_points(text, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION award_confirmed_transaction_points(uuid) TO authenticated;
-- EXECUTE tylko service_role; panel: admin_determine_highest_loan_winner (migracja publish_security_loan_winner_rpc_grants).
