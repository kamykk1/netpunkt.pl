/*
  # Improve SystemPartnerski.pl integration

  1. Add missing 'signup' action type rule.
  2. Update existing rules with descriptions and offer URLs.
  3. Set proper default points per action.
*/

-- Add missing 'signup' rule
INSERT INTO public.partner_product_rules (partner_slug, action_type, action_label, points_awarded, min_value_pln, is_active)
VALUES ('systempartnerski', 'signup', 'Rejestracja', 75, 0, true)
ON CONFLICT DO NOTHING;

-- Update existing rules with descriptions and offer URLs
UPDATE public.partner_product_rules
SET description = 'Złóż wniosek o kredyt gotówkowy przez SystemPartnerski.pl i otrzymaj punkty po potwierdzeniu.',
    offer_url = 'https://systempartnerski.pl/kredyt-gotowkowy',
    updated_at = now()
WHERE partner_slug = 'systempartnerski' AND action_type = 'loan';

UPDATE public.partner_product_rules
SET description = 'Złóż wniosek o kartę kredytową przez SystemPartnerski.pl i otrzymaj punkty po potwierdzeniu.',
    offer_url = 'https://systempartnerski.pl/karta-kredytowa',
    updated_at = now()
WHERE partner_slug = 'systempartnerski' AND action_type = 'credit_card';

UPDATE public.partner_product_rules
SET description = 'Otwórz konto bankowe przez SystemPartnerski.pl i otrzymaj punkty po potwierdzeniu.',
    offer_url = 'https://systempartnerski.pl/konto-bankowe',
    updated_at = now()
WHERE partner_slug = 'systempartnerski' AND action_type = 'account';

UPDATE public.partner_product_rules
SET description = 'Wykup ubezpieczenie przez SystemPartnerski.pl i otrzymaj punkty po potwierdzeniu.',
    offer_url = 'https://systempartnerski.pl/ubezpieczenie',
    updated_at = now()
WHERE partner_slug = 'systempartnerski' AND action_type = 'insurance';

UPDATE public.partner_product_rules
SET description = 'Załóż lokatę lub inwestycję przez SystemPartnerski.pl i otrzymaj punkty po potwierdzeniu.',
    offer_url = 'https://systempartnerski.pl/lokata',
    updated_at = now()
WHERE partner_slug = 'systempartnerski' AND action_type = 'investment';

UPDATE public.partner_product_rules
SET description = 'Złóż wniosek o kredyt hipoteczny przez SystemPartnerski.pl i otrzymaj punkty po potwierdzeniu.',
    offer_url = 'https://systempartnerski.pl/kredyt-hipoteczny',
    updated_at = now()
WHERE partner_slug = 'systempartnerski' AND action_type = 'mortgage';

UPDATE public.partner_product_rules
SET description = 'Zarejestruj się w serwisie partnera przez SystemPartnerski.pl i otrzymaj punkty.',
    offer_url = 'https://systempartnerski.pl/rejestracja',
    updated_at = now()
WHERE partner_slug = 'systempartnerski' AND action_type = 'signup';
