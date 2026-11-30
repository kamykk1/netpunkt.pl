/*
  # Integrate TradeDoubler.com + auto-update offers for all partners

  1. Add tradedoubler to partner_programs (already exists but disabled, enable it).
  2. Add default product rules for tradedoubler.
  3. Add columns to partner_product_rules for richer offer data (description, image_url, offer_url, original_offer_id).
*/

-- Enable tradedoubler
UPDATE public.partner_programs
   SET is_enabled = true,
       api_url = 'https://api.tradedoubler.com',
       name = 'TradeDoubler.com'
 WHERE slug = 'tradedoubler';

-- Add columns for richer offer data to partner_product_rules
ALTER TABLE public.partner_product_rules
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS offer_url text,
  ADD COLUMN IF NOT EXISTS original_offer_id text;

-- Default product rules for tradedoubler
INSERT INTO public.partner_product_rules (partner_slug, action_type, action_label, points_awarded, min_value_pln, is_active)
VALUES
  ('tradedoubler', 'sale',        'Zakupy (CPA)',         100, 0, true),
  ('tradedoubler', 'lead',        'Lead (CPL)',            50,  0, true),
  ('tradedoubler', 'signup',      'Rejestracja',           75,  0, true),
  ('tradedoubler', 'loan',        'Kredyt gotówkowy',     500, 1000, true),
  ('tradedoubler', 'credit_card', 'Karta kredytowa',     300, 0, true),
  ('tradedoubler', 'account',     'Konto bankowe',       200, 0, true),
  ('tradedoubler', 'insurance',   'Ubezpieczenie',       150, 0, true)
ON CONFLICT DO NOTHING;
