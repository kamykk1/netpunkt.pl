-- Szablon e-mail: alerty sklepu (watch dostępności, spadek ceny na liście życzeń).
-- Pełny HTML: przycisk „Przywróć domyślny” dla klucza shop_product_alert w UI.

INSERT INTO public.email_templates (
  template_key,
  name,
  subject,
  subject_pl,
  subject_en,
  variables,
  is_active
)
SELECT
  'shop_product_alert',
  'Alert sklepu (watch / lista życzeń)',
  '{{alert_title}} — netpunkt.pl',
  '{{alert_title}} — netpunkt.pl',
  '{{alert_title}} — netpunkt.pl',
  '{{full_name}}, {{alert_title}}, {{alert_message}}, {{alert_url}}, {{cta_block}}',
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.email_templates t WHERE t.template_key = 'shop_product_alert'
);