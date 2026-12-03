/*
  # Affiliate Network Integration (Admitad + MyLead)

  1. New table: affiliate_offers
     - Stores products imported from Admitad/MyLead affiliate networks
     - Each offer has tracking_url, commission info, image, price, source network
     - Admin can approve/reject; active offers show in shop

  2. New table: affiliate_orders
     - Orders placed by users for affiliate products (purchased with points)
     - Status flow: pending → approved → ordered → confirmed → completed
     - Admin approves order, then places it on AliExpress via affiliate link
     - Commission is tracked back to the platform

  3. Settings: affiliate network credentials + sync config
     - admitad_client_id, admitad_client_secret, admitad_scope
     - mylead_api_key, mylead_campaign_id
     - affiliate_active_network (admitad | mylead | both)
     - affiliate_sync_enabled, affiliate_aliexpress_campaign_id
     - affiliate_default_commission_percent
     - affiliate_auto_import_enabled
*/

-- ── affiliate_offers table ──────────────────────────────────
CREATE TABLE IF NOT EXISTS public.affiliate_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  image_url text,
  product_url text,
  tracking_url text NOT NULL,
  external_id text,
  source_network text NOT NULL DEFAULT 'admitad',
  category text,
  price_pln numeric,
  points_price integer NOT NULL DEFAULT 100,
  commission_pln numeric,
  commission_percent numeric,
  currency text DEFAULT 'PLN',
  status text NOT NULL DEFAULT 'pending',
  is_featured boolean DEFAULT false,
  stock integer DEFAULT -1,
  imported_at timestamptz DEFAULT now(),
  last_synced_at timestamptz,
  metadata jsonb,
  created_by uuid,
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE public.affiliate_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_affiliate_offers" ON public.affiliate_offers;
CREATE POLICY "anon_select_affiliate_offers" ON public.affiliate_offers
  FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR lower(COALESCE(status, '')) IN ('active', 'approved')
  );

DROP POLICY IF EXISTS "auth_insert_affiliate_offers" ON public.affiliate_offers;
CREATE POLICY "auth_insert_affiliate_offers" ON public.affiliate_offers
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "auth_update_affiliate_offers" ON public.affiliate_offers;
CREATE POLICY "auth_update_affiliate_offers" ON public.affiliate_offers
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "auth_delete_affiliate_offers" ON public.affiliate_offers;
CREATE POLICY "auth_delete_affiliate_offers" ON public.affiliate_offers
  FOR DELETE TO authenticated USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_affiliate_offers_status ON public.affiliate_offers(status);
CREATE INDEX IF NOT EXISTS idx_affiliate_offers_network ON public.affiliate_offers(source_network);
CREATE INDEX IF NOT EXISTS idx_affiliate_offers_external ON public.affiliate_offers(external_id, source_network);

-- ── affiliate_orders table ──────────────────────────────────
CREATE TABLE IF NOT EXISTS public.affiliate_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  offer_id uuid REFERENCES public.affiliate_offers(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  product_image text,
  tracking_url text,
  points_paid integer NOT NULL DEFAULT 0,
  cash_price_pln numeric,
  commission_pln numeric,
  status text NOT NULL DEFAULT 'pending',
  admin_notes text,
  user_notes text,
  shipping_address text,
  order_number text,
  external_transaction_id text,
  source_network text DEFAULT 'admitad',
  created_by uuid,
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE public.affiliate_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_affiliate_orders" ON public.affiliate_orders;
CREATE POLICY "select_own_affiliate_orders" ON public.affiliate_orders
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_affiliate_orders" ON public.affiliate_orders;
CREATE POLICY "insert_own_affiliate_orders" ON public.affiliate_orders
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_affiliate_orders" ON public.affiliate_orders;
CREATE POLICY "update_own_affiliate_orders" ON public.affiliate_orders
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Moderator widzi i edytuje wszystkie zamówienia; użytkownik tylko swoje (polityki powyżej).
DROP POLICY IF EXISTS "admin_select_all_affiliate_orders" ON public.affiliate_orders;
CREATE POLICY "admin_select_all_affiliate_orders" ON public.affiliate_orders
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_update_affiliate_orders" ON public.affiliate_orders;
CREATE POLICY "admin_update_affiliate_orders" ON public.affiliate_orders
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_affiliate_orders_user ON public.affiliate_orders(user_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_orders_status ON public.affiliate_orders(status);

-- ── Settings ────────────────────────────────────────────────
INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('affiliate_active_network', 'admitad', 'text', 'affiliate', 'Aktywna sieć afiliacyjna: admitad | mylead | both'),
  ('affiliate_sync_enabled', 'true', 'boolean', 'affiliate', 'Automatyczna synchronizacja ofert'),
  ('affiliate_auto_import_enabled', 'false', 'boolean', 'affiliate', 'Automatyczny import nowych ofert do sklepu'),
  ('affiliate_default_points_price', '500', 'integer', 'affiliate', 'Domyślna cena w punktach dla importowanych ofert'),
  ('affiliate_default_commission_percent', '5', 'numeric', 'affiliate', 'Domyślny % prowizji dla ofert bez prowizji'),
  ('admitad_client_id', '', 'text', 'affiliate', 'Admitad OAuth2 client_id'),
  ('admitad_client_secret', '', 'text', 'affiliate', 'Admitad OAuth2 client_secret'),
  ('admitad_scope', 'coupons public_data advcampaigns', 'text', 'affiliate', 'Admitad OAuth2 scope'),
  ('admitad_aliexpress_campaign_id', '', 'text', 'affiliate', 'ID kampanii AliExpress w Admitad'),
  ('mylead_api_key', '', 'text', 'affiliate', 'MyLead API key'),
  ('mylead_campaign_id', '', 'text', 'affiliate', 'MyLead campaign ID dla AliExpress'),
  ('affiliate_last_sync_at', '', 'text', 'affiliate', 'Data ostatniej synchronizacji ofert afiliacyjnych')
ON CONFLICT (setting_key) DO UPDATE SET
  setting_value = EXCLUDED.setting_value,
  description = EXCLUDED.description,
  category = EXCLUDED.category;
