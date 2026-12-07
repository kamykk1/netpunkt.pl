/*
  Admin: odczyt sekretów do formularza + fallback sp_api_token → klucze per kategoria.
*/

CREATE OR REPLACE FUNCTION public.admin_get_site_settings(p_keys text[])
RETURNS TABLE(setting_key text, setting_value text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;
  RETURN QUERY
    SELECT s.setting_key, s.setting_value
    FROM public.site_settings s
    WHERE s.setting_key = ANY(p_keys);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_site_settings(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_site_settings(text[]) TO authenticated;

-- Jeśli admin zapisał tylko stary sp_api_token, skopiuj do kategorii (gdy puste).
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
    SELECT v_key, v_token, 'text', v_cat, 'Skopiowano z sp_api_token', now(), now()
    WHERE NOT EXISTS (
      SELECT 1 FROM public.site_settings s
      WHERE s.setting_key = v_key AND btrim(COALESCE(s.setting_value, '')) <> ''
    );
  END LOOP;
END $$;

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES ('sp_enabled', 'true', 'boolean', 'systempartnerski', 'Integracja SP włączona')
ON CONFLICT (setting_key) DO NOTHING;