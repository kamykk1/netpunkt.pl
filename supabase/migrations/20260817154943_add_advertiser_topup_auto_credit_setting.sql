/*
  # F3 — advertiser top-up must not create credit without payment

  Adds the `advertiser_topup_auto_credit` setting, defaulting to 'false'.
  While it is false, `proxy-advertiser-topup` issues a pending invoice and
  leaves the advertiser balance untouched.
*/

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
SELECT 'advertiser_topup_auto_credit', 'false', 'boolean', 'advertiser',
       'Automatycznie zasilaj saldo reklamodawcy bez potwierdzenia płatności (niezalecane)'
WHERE NOT EXISTS (
  SELECT 1 FROM public.site_settings WHERE setting_key = 'advertiser_topup_auto_credit'
);
