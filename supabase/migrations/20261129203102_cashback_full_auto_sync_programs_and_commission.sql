/*
# Pełna automatyzacja synchronizacji programów + prowizje sieci

1. Cel
- Automatyczne pobieranie WSZYSTKICH programów przyłączonych do konta wydawcy w Awin i TradeDoubler
  (dotychczas wymagane były ręcznie wpisane ID programów).
- Admin potwierdza każdy program (publikacja) i ustawia stawkę dla użytkowników.
- Panel admina pokazuje prowizję proponowaną przez sieć afiliacyjną.

2. Nowe kolumny
- `cashback_stores.network_program_id` (text) — identyfikator programu w sieci afiliacyjnej.
- `cashback_stores.network_commission` (text) — prowizja proponowana przez sieć (np. "5.5% / 12 PLN"),
  wyświetlana tylko w panelu admina.
- `cashback_stores.is_approved` (boolean, domyślnie false) — czy admin zatwierdził program.
- `cashback_coupons.network_commission` (text) — prowizja sieci na poziomie kuponu.

3. Zmodyfikowane tabele
- `cashback_stores`: dodane kolumny powyżej, indeks `cashback_stores_network_program_id_idx`.
- `cashback_coupons`: dodana kolumna + indeks.

4. Nowe ustawienia (site_settings, INSERT ... ON CONFLICT DO NOTHING)
- `awin_publisher_id` — ID konta wydawcy Awin (parametr awinaffid w linkach).
- `tradedoubler_site_id` — ID witryny TradeDoubler (parametr a= w linkach clk.tradedoubler.com).
- `cashback_sync_awin_auto_all` — pobieraj wszystkie programy Awin (pusty filtr ID = auto-discovery).
- `cashback_sync_tradedoubler_auto_all` — jw. dla TradeDoubler.

5. Bezpieczeństwo
- Tylko zmiany strukturalne i ustawienia; RLS na tabelach cashback jest niezmieniony
  (site_settings pozostają ukryte przed członkami dla kluczy sekretowych przez istniejącą politykę).
- Tabele cashback (sklepy, kupony) nadal tylko do odczytu dla zalogowanych; zapisy przez service_role.
*/

ALTER TABLE cashback_stores ADD COLUMN IF NOT EXISTS network_program_id text;
ALTER TABLE cashback_stores ADD COLUMN IF NOT EXISTS network_commission text;
ALTER TABLE cashback_stores ADD COLUMN IF NOT EXISTS is_approved boolean NOT NULL DEFAULT false;
ALTER TABLE cashback_coupons ADD COLUMN IF NOT EXISTS network_commission text;

CREATE INDEX IF NOT EXISTS cashback_stores_network_program_id_idx ON cashback_stores (network_program_id);
CREATE INDEX IF NOT EXISTS cashback_coupons_network_commission_idx ON cashback_coupons (network_commission);

INSERT INTO site_settings (setting_key, setting_value) VALUES
  ('awin_publisher_id', ''),
  ('tradedoubler_site_id', ''),
  ('cashback_sync_awin_auto_all', 'true'),
  ('cashback_sync_tradedoubler_auto_all', 'true')
ON CONFLICT (setting_key) DO NOTHING;
