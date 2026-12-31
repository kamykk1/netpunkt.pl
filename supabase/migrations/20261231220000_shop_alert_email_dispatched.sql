-- Kolejka e-maili do powiadomień sklepu (watch dostępności, lista życzeń).

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS email_dispatched_at timestamptz;

COMMENT ON COLUMN public.notifications.email_dispatched_at IS
  'Kiedy wysłano mail transakcyjny powiązany z tym powiadomieniem (edge sklepu).';

CREATE INDEX IF NOT EXISTS idx_notifications_shop_email_pending
  ON public.notifications (created_date DESC)
  WHERE email_dispatched_at IS NULL
    AND type IN (
      'shop_product_available',
      'shop_product_unavailable',
      'shop_wishlist_price_drop'
    );