-- Zakupy w statystykach = klik „Kup” (purchase_click), nie zamówienia z bazy ani link źródłowy.

DROP FUNCTION IF EXISTS public.admin_marketplace_shop_stats(integer);
DROP FUNCTION IF EXISTS public.admin_partner_shop_stats(integer);
DROP FUNCTION IF EXISTS public.log_shop_product_click(uuid);

CREATE OR REPLACE FUNCTION public.log_shop_product_click(
  p_product_id uuid,
  p_click_kind text DEFAULT 'source_link'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_kind text := COALESCE(NULLIF(trim(p_click_kind), ''), 'source_link');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Wymagane logowanie';
  END IF;
  IF v_kind NOT IN ('source_link', 'purchase_click') THEN
    RAISE EXCEPTION 'Nieprawidłowy typ zdarzenia';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.shop_products sp
    WHERE sp.id = p_product_id AND sp.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Produkt nieaktywny lub nie istnieje';
  END IF;

  INSERT INTO public.shop_product_clicks (product_id, user_id, click_kind)
  VALUES (p_product_id, auth.uid(), v_kind);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_marketplace_shop_stats(p_days integer DEFAULT 365)
RETURNS TABLE (
  product_id uuid,
  product_name text,
  source_portal text,
  product_type text,
  click_count bigint,
  purchase_count bigint,
  clicks_period bigint,
  purchases_period bigint,
  orders_fulfilled bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $function$
DECLARE
  v_since timestamptz := now() - make_interval(days => GREATEST(1, LEAST(COALESCE(p_days, 365), 730)));
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  RETURN QUERY
  SELECT
    sp.id,
    sp.name,
    COALESCE(sp.source_portal, sp.product_type),
    sp.product_type,
    COALESCE(ev.source_clicks, 0)::bigint,
    COALESCE(ev.purchase_clicks, 0)::bigint,
    COALESCE(ev.source_clicks_period, 0)::bigint,
    COALESCE(ev.purchase_clicks_period, 0)::bigint,
    COALESCE(ord.fulfilled, 0)::bigint
  FROM public.shop_products sp
  LEFT JOIN (
    SELECT
      c.product_id,
      COUNT(*) FILTER (WHERE c.click_kind = 'source_link')::bigint AS source_clicks,
      COUNT(*) FILTER (WHERE c.click_kind = 'purchase_click')::bigint AS purchase_clicks,
      COUNT(*) FILTER (WHERE c.click_kind = 'source_link' AND c.created_date >= v_since)::bigint AS source_clicks_period,
      COUNT(*) FILTER (WHERE c.click_kind = 'purchase_click' AND c.created_date >= v_since)::bigint AS purchase_clicks_period
    FROM public.shop_product_clicks c
    GROUP BY c.product_id
  ) ev ON ev.product_id = sp.id
  LEFT JOIN (
    SELECT
      so.product_id::uuid AS pid,
      COUNT(*) FILTER (WHERE so.status NOT IN ('cancelled', 'awaiting_payment'))::bigint AS fulfilled
    FROM public.shop_orders so
    WHERE so.product_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    GROUP BY so.product_id::uuid
  ) ord ON ord.pid = sp.id
  WHERE sp.product_type IN ('aliexpress', 'temu', 'allegro', 'custom')
     OR sp.source_portal IS NOT NULL
  ORDER BY COALESCE(ev.purchase_clicks, 0) + COALESCE(ev.source_clicks, 0) DESC, sp.name;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_partner_shop_stats(p_days integer DEFAULT 365)
RETURNS TABLE (
  offer_id uuid,
  offer_name text,
  marketplace text,
  source_network text,
  purchase_click_count bigint,
  confirmed_count bigint,
  in_app_order_count bigint,
  purchases_period bigint,
  confirmed_period bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $function$
DECLARE
  v_since timestamptz := now() - make_interval(days => GREATEST(1, LEAST(COALESCE(p_days, 365), 730)));
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  RETURN QUERY
  SELECT
    o.id,
    o.name,
    COALESCE(o.marketplace, 'aliexpress'),
    COALESCE(o.source_network, ''),
    COUNT(*) FILTER (WHERE ao.status = 'redirect')::bigint,
    COUNT(*) FILTER (WHERE ao.status IN ('confirmed', 'approved', 'completed'))::bigint,
    COUNT(*) FILTER (WHERE ao.points_paid > 0 AND ao.status NOT IN ('redirect', 'cancelled'))::bigint,
    COUNT(*) FILTER (WHERE ao.status = 'redirect' AND ao.created_date >= v_since)::bigint,
    COUNT(*) FILTER (
      WHERE ao.status IN ('confirmed', 'approved', 'completed') AND ao.created_date >= v_since
    )::bigint
  FROM public.affiliate_offers o
  LEFT JOIN public.affiliate_orders ao ON ao.offer_id = o.id
  GROUP BY o.id, o.name, o.marketplace, o.source_network
  HAVING COUNT(ao.id) > 0
  ORDER BY COUNT(*) FILTER (WHERE ao.status = 'redirect') DESC, o.name;
END;
$function$;