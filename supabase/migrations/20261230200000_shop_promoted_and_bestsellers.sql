-- Produkty promowane na sklepie (kafelki) + RPC najczęściej kupowanych.

ALTER TABLE public.shop_products
  ADD COLUMN IF NOT EXISTS shop_promoted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS shop_promoted_sort smallint;

COMMENT ON COLUMN public.shop_products.shop_promoted IS 'Kafelek „Promowane” na stronie /Shop (max 3 w panelu admina)';
COMMENT ON COLUMN public.shop_products.shop_promoted_sort IS 'Kolejność kafelka 1–3';

CREATE INDEX IF NOT EXISTS idx_shop_products_promoted
  ON public.shop_products (shop_promoted, shop_promoted_sort NULLS LAST)
  WHERE shop_promoted = true;

CREATE OR REPLACE FUNCTION public.list_shop_bestseller_product_ids(p_limit integer DEFAULT 3)
RETURNS TABLE (product_id uuid, purchase_score bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    sp.id AS product_id,
    (
      COALESCE((
        SELECT COUNT(*)::bigint FROM public.shop_product_clicks c
        WHERE c.product_id = sp.id AND c.click_kind = 'purchase_click'
      ), 0)
      + COALESCE((
        SELECT COUNT(*)::bigint FROM public.shop_orders o
        WHERE o.product_id = sp.id::text AND o.status NOT IN ('cancelled')
      ), 0)
    ) AS purchase_score
  FROM public.shop_products sp
  WHERE sp.status = 'active'
  ORDER BY purchase_score DESC, sp.created_date DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 3), 12));
$$;

REVOKE ALL ON FUNCTION public.list_shop_bestseller_product_ids(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_shop_bestseller_product_ids(integer) TO anon, authenticated;