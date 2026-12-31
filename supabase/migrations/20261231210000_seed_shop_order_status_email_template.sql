-- Szablon e-mail: status zamówienia sklepu (edycja w panelu Admin → Szablony e-mail).
-- Pełny HTML: przycisk „Przywróć domyślny” dla klucza shop_order_status w UI.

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
  'shop_order_status',
  'Status zamówienia sklepu',
  'Zamówienie {{order_ref}} — {{status_label}}',
  'Zamówienie {{order_ref}} — {{status_label}}',
  'Order {{order_ref}} — {{status_label}}',
  '{{full_name}}, {{product_name}}, {{order_ref}}, {{status_label}}, {{status_message}}, {{tracking_block}}, {{profile_url}}',
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.email_templates t WHERE t.template_key = 'shop_order_status'
);