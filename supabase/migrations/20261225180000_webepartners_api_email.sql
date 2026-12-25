INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('webepartners_api_email', '', 'text', 'affiliate', 'WebPartners API — e-mail konta (login Basic Auth)')
ON CONFLICT (setting_key) DO NOTHING;