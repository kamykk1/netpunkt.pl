/*
  # Full automation for SystemPartnerski.pl and Money2Money.com.pl

  1. Enable the money2money partner program (was disabled).
  2. Ensure both programs have api_secret set so postbacks can be authenticated.
  3. Add missing money2money product rules (insurance, mortgage, investment).
  4. Add a unique index on external_order_id to enforce postback dedup at the DB level.
*/

-- Enable money2money
UPDATE public.partner_programs
   SET is_enabled = true
 WHERE slug = 'money2money';

-- Ensure both enabled programs have an api_secret for postback auth.
-- If empty, set a placeholder so the fail-closed check in partner-postback
-- rejects unauthenticated calls until the admin fills in the real secret.
UPDATE public.partner_programs
   SET api_secret = 'CHANGE_ME_' || slug
 WHERE slug IN ('systempartnerski', 'money2money')
   AND (api_secret IS NULL OR trim(api_secret) = '');

-- Add missing money2money product rules
INSERT INTO public.partner_product_rules (partner_slug, action_type, action_label, points_awarded, min_value_pln, is_active)
VALUES
  ('money2money', 'insurance',  'Ubezpieczenie',       150, 0,     true),
  ('money2money', 'mortgage',   'Kredyt hipoteczny',   1000, 50000, true),
  ('money2money', 'investment', 'Lokata / inwestycja', 250, 1000,  true)
ON CONFLICT DO NOTHING;

-- Dedup index: prevents duplicate postbacks for the same external order
CREATE UNIQUE INDEX IF NOT EXISTS partner_transactions_external_order_id_uniq
  ON public.partner_transactions (external_order_id)
  WHERE external_order_id IS NOT NULL;
