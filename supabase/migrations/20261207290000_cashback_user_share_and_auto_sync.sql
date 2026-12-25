/*
  Cashback: domyślnie auto-sync włączony; stawka widoczna = 45% oferty sieci (network_commission).
*/

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('cashback_sync_enabled', 'true', 'boolean', 'cashback', 'Automatyczna synchronizacja programów cashback'),
  ('cashback_auto_import_stores', 'true', 'boolean', 'cashback', 'Import nowych sklepów z sync'),
  ('cashback_user_share_percent', '45', 'number', 'cashback', 'Udział użytkownika w prowizji sieci (%)')
ON CONFLICT (setting_key) DO UPDATE
SET setting_value = EXCLUDED.setting_value,
    updated_date = now()
WHERE public.site_settings.setting_value IN ('false', '', '0');

-- Przelicz widoczne stawki z zapisanego network_commission (pierwsza liczba w tekście → × 45%).
DO $$
DECLARE
  r record;
  v_offer numeric;
  v_match text[];
BEGIN
  FOR r IN
    SELECT id, network_commission, rate_type
    FROM public.cashback_stores
    WHERE network_commission IS NOT NULL AND btrim(network_commission) <> ''
  LOOP
    v_match := regexp_match(replace(r.network_commission, ',', '.'), '(\d+(\.\d+)?)');
    IF v_match IS NULL THEN
      CONTINUE;
    END IF;
    v_offer := v_match[1]::numeric;
    IF v_offer IS NULL OR v_offer <= 0 THEN
      CONTINUE;
    END IF;
    UPDATE public.cashback_stores
    SET rate_value = round(v_offer * 0.45, 2),
        rate_type = COALESCE(r.rate_type, 'percent'),
        updated_at = now()
    WHERE id = r.id;
  END LOOP;
END $$;