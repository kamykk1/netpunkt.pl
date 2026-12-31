-- Publiczny podgląd historii cen produktów marketplace (tylko aktywne oferty).

CREATE OR REPLACE FUNCTION public.get_shop_product_price_history(
  p_product_id uuid,
  p_limit int DEFAULT 24
)
RETURNS TABLE (
  recorded_at timestamptz,
  points_price numeric,
  pln_estimate numeric,
  source_price_text text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT h.recorded_at, h.points_price, h.pln_estimate, h.source_price_text
  FROM public.shop_product_price_history h
  INNER JOIN public.shop_products p ON p.id = h.product_id
  WHERE h.product_id = p_product_id
    AND p.status = 'active'
    AND p.product_type IN ('aliexpress', 'temu', 'allegro', 'custom')
  ORDER BY h.recorded_at ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 24), 2), 50);
$$;

GRANT EXECUTE ON FUNCTION public.get_shop_product_price_history(uuid, int) TO anon, authenticated;

COMMENT ON FUNCTION public.get_shop_product_price_history IS
  'Ostatnie zmiany ceny (punkty/PLN) dla aktywnego produktu portalu — do wykresu w sklepie.';