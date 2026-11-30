/*
# System cashback + kupony — część 1: schemat bazy i śledzenie kliknięć

1. Cel
   Przebudowa starego systemu cashback (tabela `cashback_transactions` oparta o
   ręczne wpisy) na pełny model "CashbackEngine": sklepy afiliacyjne -> kliknięcia
   z unikalnym click_id -> transakcje z sieci afiliacyjnych -> zatwierdzanie ->
   wypłaty w punktach systemowych.

2. Nowe tabele
   - `cashback_stores` — sklepy: nazwa, slug, logo, opis, kategoria, sieć afiliacyjna,
     stawka cashbacku (procentowa LUB kwotowa), bazowy link afiliacyjny, parametr
     SubID (np. `?subid=`), flaga aktywności, kolejność.
   - `cashback_coupons` — kupony powiązane ze sklepem: kod, opis, link, data wygaśnięcia.
   - `cashback_clicks` — log kliknięć: click_id (uuid), user_id, store_id, ip, user-agent.
   - `cashback_tx` — transakcje z sieci: transaction_id z sieci, click_id, user_id,
     store_id, order_amount, commission_amount, cashback_amount, status
     (pending/approved/declined), sieć, surowy payload postbacku.
   - `cashback_payouts` — wypłaty: user_id, kwota (w punktach), metoda, dane, status
     (requested/paid/rejected), `points_spent` (czy punkty już odjęte).

3. Modyfikacje istniejących obiektów
   - Żadna istniejąca tabela NIE jest modyfikowana ani usuwana. Stara
     `cashback_transactions` zostaje nietknięta (bezpieczeństwo danych);
     nowe moduły używają `cashback_tx`, by nie kolidować ze starym systemem.
   - Salda użytkowników będą korzystać z istniejących kolumn
     `user_profiles.cashback_pending` / `cashback_confirmed` (bez zmian schematu).

4. Bezpieczeństwo (RLS + granty)
   - RLS włączone na WSZYSTKICH nowych tabelach.
   - `cashback_stores`, `cashback_coupons`: SELECT dla authenticated (katalog sklepów);
     INSERT/UPDATE/DELETE tylko dla adminów (funkcja `is_admin()`).
   - `cashback_clicks`: INSERT własnych kliknięć (default auth.uid()), SELECT tylko własnych.
   - `cashback_tx`: SELECT tylko własnych; zapisy przez funkcje serwerowe/admina.
   - `cashback_payouts`: SELECT własnych, INSERT własnych (wniosek o wypłatę);
     zmiany statusów tylko admin.
   - Granty: `authenticated` tylko na potrzebne akcje, `service_role` pełny
     (funkcje Deno / postbacki sieci).

5. Uwagi
   - Stawka: `rate_type` = 'percent' (procent od zamówienia) lub 'fixed' (kwota
     stała za zamówienie); `max_rate` opcjonalny (np. "do 5%").
   - SubID: trzy pola — nazwa parametru, pozycja (query) i template
     placeholderów, aby obsłużyć Awin (`?clickref=`), Admitad (`?subid=`),
     TradeDoubler (`?eprt=` itd.).
*/

-- ========== SKLEPY ==========
CREATE TABLE IF NOT EXISTS cashback_stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  logo_url text,
  description text,
  category text DEFAULT 'inne',
  network text NOT NULL DEFAULT 'direct',
  rate_type text NOT NULL DEFAULT 'percent' CHECK (rate_type IN ('percent','fixed')),
  rate_value numeric NOT NULL DEFAULT 0,
  max_rate numeric,
  affiliate_url text NOT NULL,
  subid_param text DEFAULT 'subid',
  subid_position text DEFAULT 'query' CHECK (subid_position IN ('query','path')),
  subid_template text DEFAULT '{CLICK_ID}',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ========== KUPONY ==========
CREATE TABLE IF NOT EXISTS cashback_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES cashback_stores(id) ON DELETE CASCADE,
  code text,
  title text NOT NULL,
  description text,
  target_url text NOT NULL,
  expires_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ========== KLIKNIĘCIA ==========
CREATE TABLE IF NOT EXISTS cashback_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  click_id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES cashback_stores(id) ON DELETE CASCADE,
  ip_address inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cashback_clicks_user ON cashback_clicks(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cashback_clicks_store ON cashback_clicks(store_id, created_at DESC);

-- ========== TRANSAKCJE (przebudowa starej cashback_transactions) ==========
CREATE TABLE IF NOT EXISTS cashback_tx (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  network_transaction_id text UNIQUE,
  click_id uuid REFERENCES cashback_clicks(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  store_id uuid REFERENCES cashback_stores(id) ON DELETE SET NULL,
  network text,
  order_amount numeric NOT NULL DEFAULT 0,
  commission_amount numeric NOT NULL DEFAULT 0,
  cashback_amount numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
  raw_payload jsonb,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cashback_tx_user ON cashback_tx(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cashback_tx_status ON cashback_tx(status);
CREATE INDEX IF NOT EXISTS idx_cashback_tx_click ON cashback_tx(click_id);

-- ========== WYPŁATY ==========
CREATE TABLE IF NOT EXISTS cashback_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL DEFAULT 'points',
  payment_details text,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','paid','rejected')),
  points_spent boolean NOT NULL DEFAULT false,
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_cashback_payouts_user ON cashback_payouts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cashback_payouts_status ON cashback_payouts(status);

-- ========== RLS ==========
ALTER TABLE cashback_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE cashback_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE cashback_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE cashback_tx ENABLE ROW LEVEL SECURITY;
ALTER TABLE cashback_payouts ENABLE ROW LEVEL SECURITY;

-- Sklepy: publiczny katalog dla zalogowanych, edycja tylko admin
DROP POLICY IF EXISTS "stores_select_auth" ON cashback_stores;
CREATE POLICY "stores_select_auth" ON cashback_stores FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "stores_admin_write" ON cashback_stores;
CREATE POLICY "stores_admin_write" ON cashback_stores FOR ALL TO authenticated
USING (is_admin()) WITH CHECK (is_admin());

-- Kupony: katalog dla zalogowanych, edycja tylko admin
DROP POLICY IF EXISTS "coupons_select_auth" ON cashback_coupons;
CREATE POLICY "coupons_select_auth" ON cashback_coupons FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "coupons_admin_write" ON cashback_coupons;
CREATE POLICY "coupons_admin_write" ON cashback_coupons FOR ALL TO authenticated
USING (is_admin()) WITH CHECK (is_admin());

-- Kliknięcia: wstawia właściciel, czyta tylko własne
DROP POLICY IF EXISTS "clicks_select_own" ON cashback_clicks;
CREATE POLICY "clicks_select_own" ON cashback_clicks FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "clicks_insert_own" ON cashback_clicks;
CREATE POLICY "clicks_insert_own" ON cashback_clicks FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "clicks_admin_write" ON cashback_clicks;
CREATE POLICY "clicks_admin_write" ON cashback_clicks FOR ALL TO authenticated
USING (is_admin()) WITH CHECK (is_admin());

-- Transakcje: użytkownik czyta tylko swoje; zapisy przez admina/serwer
DROP POLICY IF EXISTS "tx_select_own" ON cashback_tx;
CREATE POLICY "tx_select_own" ON cashback_tx FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "tx_admin_write" ON cashback_tx;
CREATE POLICY "tx_admin_write" ON cashback_tx FOR ALL TO authenticated
USING (is_admin()) WITH CHECK (is_admin());

-- Wypłaty: wniosek własny, podgląd własny, decyzje admina
DROP POLICY IF EXISTS "payouts_select_own" ON cashback_payouts;
CREATE POLICY "payouts_select_own" ON cashback_payouts FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "payouts_insert_own" ON cashback_payouts;
CREATE POLICY "payouts_insert_own" ON cashback_payouts FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id AND points_spent = false AND status = 'requested');

DROP POLICY IF EXISTS "payouts_admin_write" ON cashback_payouts;
CREATE POLICY "payouts_admin_write" ON cashback_payouts FOR ALL TO authenticated
USING (is_admin()) WITH CHECK (is_admin());

-- ========== GRANTY ==========
GRANT SELECT ON cashback_stores, cashback_coupons TO authenticated;
GRANT SELECT, INSERT ON cashback_clicks TO authenticated;
GRANT SELECT ON cashback_tx TO authenticated;
GRANT SELECT, INSERT ON cashback_payouts TO authenticated;
GRANT ALL ON cashback_stores, cashback_coupons, cashback_clicks, cashback_tx, cashback_payouts TO service_role;
