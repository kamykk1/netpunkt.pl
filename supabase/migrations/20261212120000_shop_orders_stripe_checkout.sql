-- Płatności Stripe w katalogu nagród (checkout + webhook).

ALTER TABLE public.shop_orders
  ADD COLUMN IF NOT EXISTS stripe_session_id text,
  ADD COLUMN IF NOT EXISTS stripe_payment_id text,
  ADD COLUMN IF NOT EXISTS payment_mode text;

CREATE INDEX IF NOT EXISTS idx_shop_orders_stripe_session ON public.shop_orders (stripe_session_id)
  WHERE stripe_session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_shop_orders_awaiting_payment ON public.shop_orders (status)
  WHERE status = 'awaiting_payment';