-- Backfill: puste sp_api_key_* uzupełnij z sp_api_token (np. po dodaniu tokena na starym VPS).
DO $$
DECLARE
  v_token text;
  v_key text;
  v_cat text;
BEGIN
  SELECT setting_value INTO v_token
  FROM public.site_settings WHERE setting_key = 'sp_api_token' LIMIT 1;
  IF v_token IS NULL OR btrim(v_token) = '' THEN
    RETURN;
  END IF;

  UPDATE public.site_settings
  SET setting_value = v_token, updated_date = now()
  WHERE setting_key LIKE 'sp_api_key_%'
    AND btrim(COALESCE(setting_value, '')) = '';

  FOR v_key, v_cat IN SELECT * FROM (VALUES
    ('sp_api_key_kredyt_gotowkowy', 'systempartnerski'),
    ('sp_api_key_kredyt_konsolidacyjny', 'systempartnerski'),
    ('sp_api_key_konto_osobiste', 'systempartnerski'),
    ('sp_api_key_konto_firmowe', 'systempartnerski'),
    ('sp_api_key_konto_oszczednosciowe', 'systempartnerski'),
    ('sp_api_key_lokata', 'systempartnerski'),
    ('sp_api_key_kredyt_hipoteczny', 'systempartnerski')
  ) AS t(k, c)
  LOOP
    INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description, created_date, updated_date)
    SELECT v_key, v_token, 'text', v_cat, 'Skopiowano z sp_api_token (backfill)', now(), now()
    WHERE NOT EXISTS (
      SELECT 1 FROM public.site_settings s WHERE s.setting_key = v_key
    );
  END LOOP;
END $$;