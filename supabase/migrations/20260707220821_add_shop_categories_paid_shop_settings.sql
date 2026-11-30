-- Shop categories for reward catalog
CREATE TABLE IF NOT EXISTS public.shop_categories (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name          text NOT NULL,
  description   text,
  image_url     text,
  slug          text,
  sort_order    integer DEFAULT 0,
  status        text DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_by    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_date  timestamptz DEFAULT now(),
  updated_date  timestamptz DEFAULT now()
);

ALTER TABLE public.shop_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "shop_categories_select_all" ON public.shop_categories
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "shop_categories_insert_admin" ON public.shop_categories
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true));

CREATE POLICY "shop_categories_update_admin" ON public.shop_categories
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true));

CREATE POLICY "shop_categories_delete_admin" ON public.shop_categories
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true));

-- Paid shop products (for Stripe integration)
CREATE TABLE IF NOT EXISTS public.paid_shop_products (
  id                  uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name                text NOT NULL,
  description         text,
  image_url           text,
  category_id         uuid REFERENCES public.shop_categories(id) ON DELETE SET NULL,
  price_pln           numeric(10,2) NOT NULL DEFAULT 0,
  original_price_pln  numeric(10,2),
  stock               integer,
  stripe_price_id     text,
  status              text DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'out_of_stock')),
  featured            boolean DEFAULT false,
  tags                text,
  created_by          uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_date        timestamptz DEFAULT now(),
  updated_date        timestamptz DEFAULT now()
);

ALTER TABLE public.paid_shop_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "paid_products_select_all" ON public.paid_shop_products
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "paid_products_insert_admin" ON public.paid_shop_products
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true));

CREATE POLICY "paid_products_update_admin" ON public.paid_shop_products
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true));

CREATE POLICY "paid_products_delete_admin" ON public.paid_shop_products
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true));

-- Paid shop orders
CREATE TABLE IF NOT EXISTS public.paid_shop_orders (
  id                uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id           uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email        text,
  user_name         text,
  product_id        uuid REFERENCES public.paid_shop_products(id) ON DELETE SET NULL,
  product_name      text,
  quantity          integer DEFAULT 1,
  unit_price_pln    numeric(10,2),
  total_price_pln   numeric(10,2),
  stripe_session_id text,
  stripe_payment_id text,
  status            text DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded')),
  shipping_address  text,
  notes             text,
  created_by        uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_date      timestamptz DEFAULT now(),
  updated_date      timestamptz DEFAULT now()
);

ALTER TABLE public.paid_shop_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "paid_orders_select" ON public.paid_shop_orders
  FOR SELECT TO authenticated USING (auth.uid() = user_id OR EXISTS (
    SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true));

CREATE POLICY "paid_orders_insert" ON public.paid_shop_orders
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "paid_orders_update_admin" ON public.paid_shop_orders
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true));

CREATE POLICY "paid_orders_delete_admin" ON public.paid_shop_orders
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_moderator = true));

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.shop_categories;
ALTER PUBLICATION supabase_realtime ADD TABLE public.paid_shop_products;
ALTER PUBLICATION supabase_realtime ADD TABLE public.paid_shop_orders;

-- Add category_id to existing shop_products if missing
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='shop_products' AND column_name='category_id') THEN
    ALTER TABLE public.shop_products ADD COLUMN category_id uuid REFERENCES public.shop_categories(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Default settings
INSERT INTO public.site_settings (setting_key, setting_value, description)
VALUES
  ('reward_catalog_enabled', 'true',    'Włącz/wyłącz katalog nagród (punktowy)'),
  ('paid_shop_enabled',      'false',   'Włącz/wyłącz sklep płatny (Stripe)'),
  ('reward_catalog_title',   'Katalog Nagród', 'Tytuł katalogu nagród'),
  ('paid_shop_title',        'Sklep',   'Tytuł sklepu płatnego');
