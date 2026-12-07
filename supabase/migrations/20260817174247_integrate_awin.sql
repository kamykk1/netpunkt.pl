/*
  # Integrate AWIN with API token

  1. Enable the awin partner program and set the API token.
  2. Add default product rules for awin.
*/

-- Enable awin; token must be configured in admin (never commit live secrets).
UPDATE public.partner_programs
   SET is_enabled = true,
       api_key = NULL,
       api_url = 'https://api.awin.com',
       name = 'AWIN',
       default_points_per_action = 100,
       points_multiplier = 1
 WHERE slug = 'awin';

-- Default product rules for awin
INSERT INTO public.partner_product_rules (partner_slug, action_type, action_label, points_awarded, min_value_pln, is_active)
VALUES
  ('awin', 'sale',        'Zakupy (CPA)',         100, 0, true),
  ('awin', 'lead',        'Lead (CPL)',            50, 0, true),
  ('awin', 'signup',      'Rejestracja',           75, 0, true),
  ('awin', 'loan',        'Kredyt gotówkowy',     500, 1000, true),
  ('awin', 'credit_card', 'Karta kredytowa',     300, 0, true),
  ('awin', 'account',     'Konto bankowe',       200, 0, true),
  ('awin', 'insurance',   'Ubezpieczenie',       150, 0, true)
ON CONFLICT DO NOTHING;
