-- Rozszerzenia sklepu: wishlist, historia cen, watch dostępności, lejek, zamówienia.

ALTER TABLE public.shop_product_availability_watches
  ADD COLUMN IF NOT EXISTS watch_mode text NOT NULL DEFAULT 'unavailable';

COMMENT ON COLUMN public.shop_product_availability_watches.watch_mode IS
  'unavailable = powiadom gdy produkt znika; available = powiadom gdy wróci na magazyn';

ALTER TABLE public.shop_product_availability_watches
  DROP CONSTRAINT IF EXISTS shop_product_availability_watches_user_id_product_id_key;

ALTER TABLE public.shop_product_availability_watches
  ADD CONSTRAINT shop_product_availability_watches_user_product_mode
  UNIQUE (user_id, product_id, watch_mode);

ALTER TABLE public.shop_products
  ADD COLUMN IF NOT EXISTS estimated_delivery_days integer,
  ADD COLUMN IF NOT EXISTS delivery_estimate_text text;

ALTER TABLE public.shop_orders
  ADD COLUMN IF NOT EXISTS tracking_carrier text;

CREATE TABLE IF NOT EXISTS public.shop_wishlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.shop_products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

ALTER TABLE public.shop_wishlist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS shop_wishlist_own ON public.shop_wishlist;
CREATE POLICY shop_wishlist_own ON public.shop_wishlist
  FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.shop_product_price_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.shop_products(id) ON DELETE CASCADE,
  source_price_text text,
  points_price numeric,
  pln_estimate numeric,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shop_price_history_product ON public.shop_product_price_history (product_id, recorded_at DESC);

ALTER TABLE public.shop_product_price_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS shop_price_history_admin ON public.shop_product_price_history;
CREATE POLICY shop_price_history_admin ON public.shop_product_price_history
  FOR SELECT TO authenticated
  USING (public.is_admin());

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('shop_use_nbp_fx', 'true', 'boolean', 'shop', 'Kursy USD/EUR z NBP (sync cen)'),
  ('shop_price_jump_alert_percent', '20', 'number', 'shop', 'Alert admina gdy cena źródłowa skoczy o X%'),
  ('shop_prices_cron_secret', '', 'text', 'shop', 'Secret do cron sync cen (sync-shop-product-prices)'),
  ('shop_weekly_digest_secret', '', 'text', 'shop', 'Secret do send-shop-weekly-digest'),
  ('shop_nbp_fx_updated_at', '', 'text', 'shop', 'Ostatnia aktualizacja kursów NBP (ISO)')
ON CONFLICT (setting_key) DO NOTHING;

DROP FUNCTION IF EXISTS public.subscribe_shop_product_availability_watch(uuid);

CREATE OR REPLACE FUNCTION public.subscribe_shop_product_availability_watch(
  p_product_id uuid,
  p_watch_mode text DEFAULT 'unavailable'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_mode text := lower(trim(coalesce(p_watch_mode, 'unavailable')));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się.';
  END IF;
  IF v_mode NOT IN ('unavailable', 'available') THEN
    RAISE EXCEPTION 'Nieprawidłowy tryb obserwacji.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.shop_products WHERE id = p_product_id) THEN
    RAISE EXCEPTION 'Nie znaleziono produktu.';
  END IF;
  INSERT INTO public.shop_product_availability_watches (user_id, product_id, watch_mode)
  VALUES (auth.uid(), p_product_id, v_mode)
  ON CONFLICT (user_id, product_id, watch_mode) DO NOTHING;
  RETURN jsonb_build_object('ok', true, 'watch_mode', v_mode);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.toggle_shop_wishlist(p_product_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Zaloguj się.'; END IF;
  IF EXISTS (SELECT 1 FROM public.shop_wishlist WHERE user_id = v_uid AND product_id = p_product_id) THEN
    DELETE FROM public.shop_wishlist WHERE user_id = v_uid AND product_id = p_product_id;
    RETURN jsonb_build_object('ok', true, 'in_wishlist', false);
  END IF;
  INSERT INTO public.shop_wishlist (user_id, product_id) VALUES (v_uid, p_product_id);
  RETURN jsonb_build_object('ok', true, 'in_wishlist', true);
END;
$fn$;

REVOKE ALL ON FUNCTION public.toggle_shop_wishlist(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.toggle_shop_wishlist(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_my_shop_watches()
RETURNS TABLE (
  product_id uuid,
  watch_mode text,
  product_name text,
  product_status text,
  created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $fn$
  SELECT w.product_id, w.watch_mode, p.name, p.status, w.created_at
  FROM public.shop_product_availability_watches w
  JOIN public.shop_products p ON p.id = w.product_id
  WHERE w.user_id = auth.uid()
  ORDER BY w.created_at DESC;
$fn$;

REVOKE ALL ON FUNCTION public.list_my_shop_watches() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_my_shop_watches() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_shop_purchase_funnel(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $fn$
DECLARE
  v_since timestamptz := now() - make_interval(days => greatest(1, coalesce(p_days, 30)));
  v_source bigint;
  v_purchase_click bigint;
  v_orders bigint;
  v_paid bigint;
  v_service_fee_pln numeric;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  SELECT COUNT(*)::bigint INTO v_source
  FROM public.shop_product_clicks
  WHERE click_kind = 'source_link' AND created_date >= v_since;

  SELECT COUNT(*)::bigint INTO v_purchase_click
  FROM public.shop_product_clicks
  WHERE click_kind = 'purchase_click' AND created_date >= v_since;

  SELECT COUNT(*)::bigint INTO v_orders
  FROM public.shop_orders
  WHERE created_date >= v_since;

  SELECT COUNT(*)::bigint INTO v_paid
  FROM public.shop_orders
  WHERE created_date >= v_since
    AND status IN ('completed', 'delivered', 'shipped');

  SELECT coalesce(sum(
    (coalesce(points_cost, points_paid, 0) * coalesce(
      (SELECT NULLIF(trim(setting_value), '')::numeric FROM site_settings WHERE setting_key = 'point_rate' LIMIT 1),
      0.1
    )) * (coalesce(
      (SELECT NULLIF(trim(setting_value), '')::numeric FROM site_settings WHERE setting_key = 'shop_marketplace_service_fee_percent' LIMIT 1),
      5
    ) / 100.0)
  ), 0) INTO v_service_fee_pln
  FROM public.shop_orders o
  WHERE o.created_date >= v_since
    AND o.product_type IN ('aliexpress', 'temu', 'allegro', 'custom');

  RETURN jsonb_build_object(
    'days', p_days,
    'clicks_source', v_source,
    'clicks_purchase', v_purchase_click,
    'orders_created', v_orders,
    'orders_shipped_or_done', v_paid,
    'estimated_service_fee_pln', round(v_service_fee_pln::numeric, 2)
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.admin_shop_purchase_funnel(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_shop_purchase_funnel(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.trg_notify_shop_product_status_watchers()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  r record;
  v_type text;
  v_title text;
  v_msg text;
BEGIN
  IF TG_OP <> 'UPDATE' OR OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;

  IF NEW.status IN ('inactive', 'out_of_stock') AND OLD.status = 'active' THEN
    v_type := 'shop_product_unavailable';
    v_title := 'Produkt niedostępny';
    v_msg := format('„%s” nie jest już dostępny w sklepie punktowym.', NEW.name);
    FOR r IN
      SELECT DISTINCT s.uid AS user_id
      FROM (
        SELECT w.user_id AS uid FROM public.shop_product_availability_watches w
        WHERE w.product_id = NEW.id AND w.watch_mode = 'unavailable'
        UNION
        SELECT o.user_id FROM public.shop_orders o
        WHERE o.product_id = NEW.id::text AND o.status IN ('pending', 'processing', 'awaiting_payment', 'ordered_at_supplier')
      ) s
    LOOP
      INSERT INTO public.notifications (user_id, type, title, message, reference_id, reference_type, link, priority, is_read)
      VALUES (r.user_id, v_type, v_title, v_msg, NEW.id::text, 'shop_product', '/Profile#shop-watches', 'high', false);
    END LOOP;
  ELSIF NEW.status = 'active' AND OLD.status IN ('inactive', 'out_of_stock') THEN
    v_type := 'shop_product_available';
    v_title := 'Produkt dostępny';
    v_msg := format('„%s” jest znowu dostępny w sklepie.', NEW.name);
    FOR r IN
      SELECT w.user_id FROM public.shop_product_availability_watches w
      WHERE w.product_id = NEW.id AND w.watch_mode = 'available'
    LOOP
      INSERT INTO public.notifications (user_id, type, title, message, reference_id, reference_type, link, priority, is_read)
      VALUES (r.user_id, v_type, v_title, v_msg, NEW.id::text, 'shop_product', '/Shop', 'medium', false);
    END LOOP;
  END IF;

  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS shop_products_unavailable_notify ON public.shop_products;
DROP TRIGGER IF EXISTS shop_products_status_watch_notify ON public.shop_products;
CREATE TRIGGER shop_products_status_watch_notify
  AFTER UPDATE OF status ON public.shop_products
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_notify_shop_product_status_watchers();

CREATE OR REPLACE FUNCTION public.admin_pending_payments_and_orders_count()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $function$
DECLARE
  v_withdrawals bigint;
  v_shop_orders bigint;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  SELECT COUNT(*)::bigint INTO v_withdrawals
  FROM public.payment_requests WHERE status = 'pending';

  SELECT COUNT(*)::bigint INTO v_shop_orders
  FROM public.shop_orders
  WHERE status IN (
    'pending', 'processing', 'awaiting_payment',
    'ordered_at_supplier', 'shipped'
  );

  RETURN jsonb_build_object(
    'withdrawals_pending', COALESCE(v_withdrawals, 0),
    'shop_orders_pending', COALESCE(v_shop_orders, 0),
    'total', COALESCE(v_withdrawals, 0) + COALESCE(v_shop_orders, 0)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.subscribe_shop_product_availability_watch(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.subscribe_shop_product_availability_watch(uuid, text) TO authenticated;