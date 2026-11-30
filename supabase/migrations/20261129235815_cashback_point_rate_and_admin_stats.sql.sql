/*
# Kurs punktowy cashbacku + statystyki admina

1. Kurs wartości punktów (ustawiany przez admina)
   - Nowe ustawienie `cashback_point_rate` w `site_settings`
     (domyślnie 100 = 1 PLN cashbacku = 100 punktów).
   - `cashback_set_tx_status` czyta kurs z ustawień przy KAŻDYM zatwierdzeniu
     (zamiast stałej 100). Kurs pobierany jest w momencie zatwierdzenia —
     zatwierdzone punkty automatycznie trafiają na konto użytkownika.
   - `cashback_set_tx_status` dostaje uprawnienie do odczytu `site_settings`
     (GRANT SELECT na kolumny setting_key/setting_value).

2. Statystyki dla admina (per sklep/program)
   - GRANT SELECT na `cashback_clicks` dla authenticated (RLS: admin widzi
     wszystkie kliknięcia dzięki nowej polityce `clicks_admin_select`,
     zwykły użytkownik nadal tylko swoje).
   - Indeksy przyspieszające zliczanie kliknięć i kuponów per sklep.

3. Bezpieczeństwo
   - Brak zmian w politykach zapisu; nowa polityka SELECT dla admina jest
     zgodna z modelem is_admin() używanym w całym projekcie.
*/

-- 1. Kurs punktowy (default 100 pkt = 1 PLN)
INSERT INTO site_settings (setting_key, setting_value, updated_date)
VALUES ('cashback_point_rate', '100', now())
ON CONFLICT (setting_key) DO NOTHING;

-- cashback_set_tx_status potrzebuje odczytać kurs z site_settings
GRANT SELECT (setting_key, setting_value) ON site_settings TO service_role;

-- 2. Admin czyta wszystkie kliknięcia (statystyki per program)
DROP POLICY IF EXISTS "clicks_admin_select" ON cashback_clicks;
CREATE POLICY "clicks_admin_select" ON cashback_clicks
FOR SELECT TO authenticated USING (is_admin());

CREATE INDEX IF NOT EXISTS cashback_clicks_store_idx ON cashback_clicks (store_id);
CREATE INDEX IF NOT EXISTS cashback_coupons_store_active_idx ON cashback_coupons (store_id) WHERE is_active = true;

-- 3. Kurs czytany w funkcji (REPLACE poniżej w osobnej migracji logicznej)
-- (funkcja aktualizowana w cashback_point_rate_function.sql)
