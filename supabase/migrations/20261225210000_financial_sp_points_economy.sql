-- Netpunkty za produkty finansowe (SystemPartnerski) pod kurs 0,01 PLN i budżet ~40% prowizji

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description, updated_date)
VALUES
  ('sp_points_kredyt_gotowkowy', '2000', 'number', 'financial', 'Netpunkty — kredyt gotówkowy (≈20 PLN wypłaty)', now()),
  ('sp_points_kredyt_konsolidacyjny', '2400', 'number', 'financial', 'Netpunkty — kredyt konsolidacyjny', now()),
  ('sp_points_konto_osobiste', '800', 'number', 'financial', 'Netpunkty — konto osobiste', now()),
  ('sp_points_konto_firmowe', '1200', 'number', 'financial', 'Netpunkty — konto firmowe', now()),
  ('sp_points_konto_oszczednosciowe', '600', 'number', 'financial', 'Netpunkty — konto oszczędnościowe', now()),
  ('sp_points_lokata', '1000', 'number', 'financial', 'Netpunkty — lokata', now()),
  ('sp_points_kredyt_hipoteczny', '6000', 'number', 'financial', 'Netpunkty — kredyt hipoteczny (≈60 PLN)', now())
ON CONFLICT (setting_key) DO UPDATE SET
  setting_value = EXCLUDED.setting_value,
  description = EXCLUDED.description,
  updated_date = now();

-- Reguły partnerów (partner_product_rules): ogranicz do 20k i podnieś zbyt niskie (stary kurs 0,10)
UPDATE public.partner_product_rules
   SET points_awarded = LEAST(20000, GREATEST(points_awarded, 500)),
       updated_date = now()
 WHERE is_active = true
   AND points_awarded < 500;

-- Reguły kwotowe (financial_point_rules) — skala pod point_rate 0,01 (koszt wypłaty ≈ netpunkty × 0,01 PLN)
UPDATE public.financial_point_rules SET
  base_points = CASE product_type
    WHEN 'loan' THEN 800
    WHEN 'mortgage' THEN 4000
    WHEN 'lokata' THEN 1000
    WHEN 'credit_card' THEN 1200
    WHEN 'account' THEN 800
    WHEN 'insurance' THEN 1000
    WHEN 'investment' THEN 1000
    WHEN 'signup' THEN 400
    WHEN 'sale' THEN 1600
    WHEN 'lead' THEN 600
    ELSE base_points
  END,
  points_per_threshold = CASE product_type
    WHEN 'loan' THEN 1400
    WHEN 'mortgage' THEN 2000
    WHEN 'lokata' THEN 400
    WHEN 'investment' THEN 400
    ELSE points_per_threshold
  END,
  max_bonus_points = CASE product_type
    WHEN 'loan' THEN 20000
    WHEN 'mortgage' THEN 20000
    WHEN 'lokata' THEN 8000
    WHEN 'investment' THEN 12000
    ELSE max_bonus_points
  END,
  updated_date = now()
WHERE is_active = true;