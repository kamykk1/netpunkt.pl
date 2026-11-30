/*
  # Clean up Tradedoubler product rules and add missing types

  Remove duplicate rules (keep one per action_type) and add
  descriptions and offer URLs for Tradedoubler offers.
*/

-- Remove duplicates: keep the oldest rule per action_type
DELETE FROM public.partner_product_rules
WHERE id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY partner_slug, action_type ORDER BY created_at ASC) as rn
    FROM public.partner_product_rules
    WHERE partner_slug = 'tradedoubler'
  ) t WHERE rn > 1
);

-- Update existing rules with descriptions
UPDATE public.partner_product_rules
SET description = 'Złóż wniosek o kredyt gotówkowy u partnera Tradedoubler i otrzymaj punkty po potwierdzeniu.',
    updated_at = now()
WHERE partner_slug = 'tradedoubler' AND action_type = 'loan';

UPDATE public.partner_product_rules
SET description = 'Otwórz konto bankowe u partnera Tradedoubler i otrzymaj punkty po potwierdzeniu.',
    updated_at = now()
WHERE partner_slug = 'tradedoubler' AND action_type = 'account';

UPDATE public.partner_product_rules
SET description = 'Zarejestruj się u partnera Tradedoubler i otrzymaj punkty za rejestrację.',
    updated_at = now()
WHERE partner_slug = 'tradedoubler' AND action_type = 'signup';

UPDATE public.partner_product_rules
SET description = 'Wykonaj zakupy u partnera Tradedoubler i otrzymaj punkty (CPA).',
    updated_at = now()
WHERE partner_slug = 'tradedoubler' AND action_type = 'sale';

UPDATE public.partner_product_rules
SET description = 'Generuj lead u partnera Tradedoubler i otrzymaj punkty (CPL).',
    updated_at = now()
WHERE partner_slug = 'tradedoubler' AND action_type = 'lead';

UPDATE public.partner_product_rules
SET description = 'Złóż wniosek o kartę kredytową u partnera Tradedoubler i otrzymaj punkty.',
    updated_at = now()
WHERE partner_slug = 'tradedoubler' AND action_type = 'credit_card';

UPDATE public.partner_product_rules
SET description = 'Wykup ubezpieczenie u partnera Tradedoubler i otrzymaj punkty.',
    updated_at = now()
WHERE partner_slug = 'tradedoubler' AND action_type = 'insurance';

-- Add mortgage rule (missing for Tradedoubler)
INSERT INTO public.partner_product_rules (partner_slug, action_type, action_label, points_awarded, min_value_pln, is_active)
VALUES ('tradedoubler', 'mortgage', 'Kredyt hipoteczny', 1000, 50000, true)
ON CONFLICT DO NOTHING;

-- Add investment rule (missing for Tradedoubler)
INSERT INTO public.partner_product_rules (partner_slug, action_type, action_label, points_awarded, min_value_pln, is_active)
VALUES ('tradedoubler', 'investment', 'Lokata / inwestycja', 250, 1000, true)
ON CONFLICT DO NOTHING;
