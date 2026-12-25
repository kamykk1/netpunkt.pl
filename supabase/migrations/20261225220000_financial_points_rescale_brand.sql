-- Przeskalowanie netPunktów za produkty finansowe (~+20%)

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description, updated_date)
VALUES
  ('sp_points_kredyt_gotowkowy', '2400', 'number', 'financial', 'netPunktów — kredyt gotówkowy', now()),
  ('sp_points_kredyt_konsolidacyjny', '2900', 'number', 'financial', 'netPunktów — kredyt konsolidacyjny', now()),
  ('sp_points_konto_osobiste', '1000', 'number', 'financial', 'netPunktów — konto osobiste', now()),
  ('sp_points_konto_firmowe', '1500', 'number', 'financial', 'netPunktów — konto firmowe', now()),
  ('sp_points_konto_oszczednosciowe', '750', 'number', 'financial', 'netPunktów — konto oszczędnościowe', now()),
  ('sp_points_lokata', '1200', 'number', 'financial', 'netPunktów — lokata', now()),
  ('sp_points_kredyt_hipoteczny', '7200', 'number', 'financial', 'netPunktów — kredyt hipoteczny', now())
ON CONFLICT (setting_key) DO UPDATE SET
  setting_value = EXCLUDED.setting_value,
  description = EXCLUDED.description,
  updated_date = now();

UPDATE public.financial_point_rules SET
  base_points = CASE product_type
    WHEN 'loan' THEN 1000
    WHEN 'mortgage' THEN 5000
    WHEN 'lokata' THEN 1200
    WHEN 'credit_card' THEN 1500
    WHEN 'account' THEN 1000
    WHEN 'insurance' THEN 1200
    WHEN 'investment' THEN 1200
    WHEN 'signup' THEN 500
    WHEN 'sale' THEN 2000
    WHEN 'lead' THEN 750
    ELSE base_points
  END,
  points_per_threshold = CASE product_type
    WHEN 'loan' THEN 1700
    WHEN 'mortgage' THEN 2400
    WHEN 'lokata' THEN 500
    WHEN 'investment' THEN 500
    ELSE points_per_threshold
  END,
  max_bonus_points = CASE product_type
    WHEN 'loan' THEN 20000
    WHEN 'mortgage' THEN 20000
    WHEN 'lokata' THEN 10000
    WHEN 'investment' THEN 15000
    ELSE max_bonus_points
  END,
  updated_date = now()
WHERE is_active = true;