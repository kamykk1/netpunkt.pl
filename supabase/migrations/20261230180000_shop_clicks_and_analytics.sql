-- Statystyki kliknięć (link źródłowy) i zakupów w sklepie portali oraz sklepie partnerskim.

CREATE TABLE IF NOT EXISTS public.shop_product_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.shop_products(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  click_kind text NOT NULL DEFAULT 'source_link',
  created_date timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shop_product_clicks_product
  ON public.shop_product_clicks (product_id);
CREATE INDEX IF NOT EXISTS idx_shop_product_clicks_created
  ON public.shop_product_clicks (created_date DESC);

ALTER TABLE public.shop_product_clicks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS shop_product_clicks_insert_own ON public.shop_product_clicks;
CREATE POLICY shop_product_clicks_insert_own ON public.shop_product_clicks
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS shop_product_clicks_admin_select ON public.shop_product_clicks;
CREATE POLICY shop_product_clicks_admin_select ON public.shop_product_clicks
  FOR SELECT TO authenticated
  USING (public.is_admin());

REVOKE ALL ON public.shop_product_clicks FROM anon;
GRANT SELECT, INSERT ON public.shop_product_clicks TO authenticated;

CREATE OR REPLACE FUNCTION public.log_shop_product_click(p_product_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Wymagane logowanie';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.shop_products sp
    WHERE sp.id = p_product_id AND sp.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Produkt nieaktywny lub nie istnieje';
  END IF;

  INSERT INTO public.shop_product_clicks (product_id, user_id, click_kind)
  VALUES (p_product_id, auth.uid(), 'source_link');
END;
$function$;

REVOKE ALL ON FUNCTION public.log_shop_product_click(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_shop_product_click(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_marketplace_shop_stats(p_days integer DEFAULT 365)
RETURNS TABLE (
  product_id uuid,
  product_name text,
  source_portal text,
  product_type text,
  click_count bigint,
  purchase_count bigint,
  clicks_period bigint,
  purchases_period bigint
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
    COALESCE(cl.total_clicks, 0)::bigint,
    COALESCE(pu.total_purchases, 0)::bigint,
    COALESCE(cl.period_clicks, 0)::bigint,
    COALESCE(pu.period_purchases, 0)::bigint
  FROM public.shop_products sp
  LEFT JOIN (
    SELECT
      c.product_id,
      COUNT(*)::bigint AS total_clicks,
      COUNT(*) FILTER (WHERE c.created_date >= v_since)::bigint AS period_clicks
    FROM public.shop_product_clicks c
    GROUP BY c.product_id
  ) cl ON cl.product_id = sp.id
  LEFT JOIN (
    SELECT
      so.product_id::uuid AS pid,
      COUNT(*) FILTER (
        WHERE so.status NOT IN ('cancelled')
      )::bigint AS total_purchases,
      COUNT(*) FILTER (
        WHERE so.status NOT IN ('cancelled') AND so.created_date >= v_since
      )::bigint AS period_purchases
    FROM public.shop_orders so
    WHERE so.product_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    GROUP BY so.product_id::uuid
  ) pu ON pu.pid = sp.id
  WHERE sp.product_type IN ('aliexpress', 'temu', 'allegro', 'custom')
     OR sp.source_portal IS NOT NULL
  ORDER BY COALESCE(cl.total_clicks, 0) + COALESCE(pu.total_purchases, 0) DESC, sp.name;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_marketplace_shop_stats(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_marketplace_shop_stats(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_partner_shop_stats(p_days integer DEFAULT 365)
RETURNS TABLE (
  offer_id uuid,
  offer_name text,
  marketplace text,
  source_network text,
  click_count bigint,
  confirmed_count bigint,
  in_app_order_count bigint,
  clicks_period bigint,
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

REVOKE ALL ON FUNCTION public.admin_partner_shop_stats(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_partner_shop_stats(integer) TO authenticated;