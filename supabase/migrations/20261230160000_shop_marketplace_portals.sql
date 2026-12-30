-- Sklep: produkty z portali (AliExpress, Temu, Allegro, indywidualne) + galeria zdjęć.

ALTER TABLE public.shop_products
  ADD COLUMN IF NOT EXISTS source_portal text,
  ADD COLUMN IF NOT EXISTS external_item_id text,
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS gallery_images jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS source_price_text text,
  ADD COLUMN IF NOT EXISTS import_metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

UPDATE public.shop_products
SET source_url = aliexpress_url,
    source_portal = 'aliexpress'
WHERE product_type = 'aliexpress'
  AND NULLIF(trim(aliexpress_url), '') IS NOT NULL
  AND (source_url IS NULL OR trim(source_url) = '');

COMMENT ON COLUMN public.shop_products.source_portal IS 'aliexpress | temu | allegro | custom';
COMMENT ON COLUMN public.shop_products.gallery_images IS 'Tablica URL zdjęć (lokalnych lub źródłowych)';

DO $storage$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    RAISE NOTICE 'Pomijam bucket shop-products — brak storage';
    RETURN;
  END IF;

  INSERT INTO storage.buckets (id, name, public)
  VALUES ('shop-products', 'shop-products', true)
  ON CONFLICT (id) DO UPDATE SET public = true;

  DROP POLICY IF EXISTS shop_products_public_read ON storage.objects;
  CREATE POLICY shop_products_public_read ON storage.objects
    FOR SELECT TO public
    USING (bucket_id = 'shop-products');

  DROP POLICY IF EXISTS shop_products_service_write ON storage.objects;
  CREATE POLICY shop_products_service_write ON storage.objects
    FOR INSERT TO service_role
    WITH CHECK (bucket_id = 'shop-products');

  DROP POLICY IF EXISTS shop_products_service_update ON storage.objects;
  CREATE POLICY shop_products_service_update ON storage.objects
    FOR UPDATE TO service_role
    USING (bucket_id = 'shop-products')
    WITH CHECK (bucket_id = 'shop-products');
END
$storage$;