-- Cotygodniowy digest sklepu: szablon e-mail + przełącznik wysyłki.

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('shop_weekly_digest_send_email', 'true', 'boolean', 'shop', 'Digest sklepu (pon): wysyłaj też e-mail (oprócz powiadomienia in-app)')
ON CONFLICT (setting_key) DO NOTHING;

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
  'shop_weekly_digest',
  'Cotygodniowy digest sklepu',
  '{{digest_title}} — netpunkt.pl',
  '{{digest_title}} — netpunkt.pl',
  '{{digest_title}} — netpunkt.pl',
  '{{full_name}}, {{digest_title}}, {{digest_message}}, {{product_list}}, {{product_names}}, {{shop_url}}, {{cta_block}}',
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.email_templates t WHERE t.template_key = 'shop_weekly_digest'
);