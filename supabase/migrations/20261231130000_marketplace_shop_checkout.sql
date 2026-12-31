-- Zakupy produktów z portali: adres dostawy w zamówieniu, przełązniki płatności punktami.

ALTER TABLE public.shop_products
  ADD COLUMN IF NOT EXISTS allow_points_payment boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.shop_products.allow_points_payment IS 'Czy można zapłacić netPunktami (produkty z portali)';

ALTER TABLE public.shop_orders
  ADD COLUMN IF NOT EXISTS delivery_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS product_type text,
  ADD COLUMN IF NOT EXISTS product_image text,
  ADD COLUMN IF NOT EXISTS user_email text,
  ADD COLUMN IF NOT EXISTS user_name text,
  ADD COLUMN IF NOT EXISTS admin_note text,
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS points_cost numeric,
  ADD COLUMN IF NOT EXISTS completed_date timestamptz;

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES (
  'shop_marketplace_points_enabled',
  'true',
  'boolean',
  'shop',
  'Zezwól na pełną zapłatę netPunktami za produkty z portali (sklep zewnętrzny)'
)
ON CONFLICT (setting_key) DO UPDATE SET
  setting_value = EXCLUDED.setting_value,
  updated_date = now();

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
  FROM public.payment_requests
  WHERE status = 'pending';

  SELECT COUNT(*)::bigint INTO v_shop_orders
  FROM public.shop_orders
  WHERE status IN ('pending', 'processing', 'awaiting_payment');

  RETURN jsonb_build_object(
    'withdrawals_pending', COALESCE(v_withdrawals, 0),
    'shop_orders_pending', COALESCE(v_shop_orders, 0),
    'total', COALESCE(v_withdrawals, 0) + COALESCE(v_shop_orders, 0)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_pending_payments_and_orders_count() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_pending_payments_and_orders_count() TO authenticated;