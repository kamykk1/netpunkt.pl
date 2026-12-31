-- Metadane galerii: polskie podpisy napisów ze zdjęć (AI) + czas synchronizacji.

ALTER TABLE public.shop_products
  ADD COLUMN IF NOT EXISTS gallery_image_meta jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS images_synced_at timestamptz;

COMMENT ON COLUMN public.shop_products.gallery_image_meta IS
  'Tablica {url, caption_pl, texts_pl} — tłumaczenie napisów na zdjęciach';

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('shop_marketplace_auto_translate', 'true', 'boolean', 'shop', 'Auto-tłumaczenie tytułu/opisu produktu portali na PL przy imporcie'),
  ('shop_marketplace_image_ai_captions', 'true', 'boolean', 'shop', 'Gemini: polskie podpisy napisów na zdjęciach produktów (wymaga klucza AI)')
ON CONFLICT (setting_key) DO NOTHING;