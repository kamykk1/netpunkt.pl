-- Śledzenie przesyłek, komunikat dla klienta, obserwacja dostępności, cennik portali (+5%).

ALTER TABLE public.shop_orders
  ADD COLUMN IF NOT EXISTS tracking_url text,
  ADD COLUMN IF NOT EXISTS status_message text;

COMMENT ON COLUMN public.shop_orders.tracking_url IS 'Publiczny link śledzenia przesyłki dla użytkownika';
COMMENT ON COLUMN public.shop_orders.status_message IS 'Komunikat o stanie realizacji widoczny dla użytkownika';

ALTER TABLE public.shop_products
  ADD COLUMN IF NOT EXISTS auto_points_price boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.shop_products.auto_points_price IS
  'Dla portali: cena netPunktów liczona z ceny źródłowej + opłata serwisowa (sync/import)';

CREATE TABLE IF NOT EXISTS public.shop_product_availability_watches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.shop_products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

ALTER TABLE public.shop_product_availability_watches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS shop_product_watch_select ON public.shop_product_availability_watches;
CREATE POLICY shop_product_watch_select ON public.shop_product_availability_watches
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS shop_product_watch_insert ON public.shop_product_availability_watches;
CREATE POLICY shop_product_watch_insert ON public.shop_product_availability_watches
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS shop_product_watch_delete ON public.shop_product_availability_watches;
CREATE POLICY shop_product_watch_delete ON public.shop_product_availability_watches
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('shop_marketplace_service_fee_percent', '5', 'number', 'shop', 'Opłata serwisowa przy wycenie produktów portali (% nad ceną źródłową)'),
  ('shop_fx_usd_pln', '4', 'number', 'shop', 'Przybliżony kurs USD→PLN do wyceny AliExpress/Temu'),
  ('shop_fx_eur_pln', '4.3', 'number', 'shop', 'Przybliżony kurs EUR→PLN do wyceny')
ON CONFLICT (setting_key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.subscribe_shop_product_availability_watch(p_product_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.shop_products WHERE id = p_product_id) THEN
    RAISE EXCEPTION 'Nie znaleziono produktu.';
  END IF;
  INSERT INTO public.shop_product_availability_watches (user_id, product_id)
  VALUES (auth.uid(), p_product_id)
  ON CONFLICT (user_id, product_id) DO NOTHING;
  RETURN jsonb_build_object('ok', true);
END;
$fn$;

REVOKE ALL ON FUNCTION public.subscribe_shop_product_availability_watch(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.subscribe_shop_product_availability_watch(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.trg_notify_shop_product_unavailable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  r record;
  v_msg text;
BEGIN
  IF TG_OP <> 'UPDATE' OR OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;
  IF NEW.status NOT IN ('inactive', 'out_of_stock') THEN
    RETURN NEW;
  END IF;

  v_msg := format('„%s” nie jest już dostępny w sklepie punktowym.', NEW.name);

  FOR r IN
    SELECT DISTINCT s.uid AS user_id
    FROM (
      SELECT w.user_id AS uid
      FROM public.shop_product_availability_watches w
      WHERE w.product_id = NEW.id
      UNION
      SELECT o.user_id AS uid
      FROM public.shop_orders o
      WHERE o.product_id = NEW.id::text
        AND o.status IN ('pending', 'processing', 'awaiting_payment')
    ) s
  LOOP
    INSERT INTO public.notifications (
      user_id, type, title, message, reference_id, reference_type, link, priority, is_read
    ) VALUES (
      r.user_id,
      'shop_product_unavailable',
      'Produkt niedostępny',
      v_msg,
      NEW.id::text,
      'shop_product',
      'shop_product:' || NEW.id::text,
      'high',
      false
    );
  END LOOP;

  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS shop_products_unavailable_notify ON public.shop_products;
CREATE TRIGGER shop_products_unavailable_notify
  AFTER UPDATE OF status ON public.shop_products
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_notify_shop_product_unavailable();