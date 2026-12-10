-- Atomowy decrement stanu magazynowego; polityki storage dla avatarów użytkownika.

CREATE OR REPLACE FUNCTION public.try_decrement_shop_stock(p_product_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_stock integer;
BEGIN
  SELECT stock INTO v_stock FROM public.shop_products WHERE id = p_product_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF v_stock = -1 THEN
    RETURN -1;
  END IF;
  IF v_stock <= 0 THEN
    RETURN NULL;
  END IF;
  UPDATE public.shop_products
  SET stock = stock - 1, updated_date = now()
  WHERE id = p_product_id AND stock > 0
  RETURNING stock INTO v_stock;
  RETURN v_stock;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_shop_stock(p_product_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.shop_products
  SET stock = stock + 1, updated_date = now()
  WHERE id = p_product_id AND stock >= 0 AND stock <> -1;
END;
$$;

REVOKE ALL ON FUNCTION public.try_decrement_shop_stock(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.try_decrement_shop_stock(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.restore_shop_stock(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_shop_stock(uuid) TO service_role;

-- Storage (Supabase) bywa wyłączone na VPS — wtedy pomijamy bucket i polityki.
DO $storage$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    RAISE NOTICE 'Pomijam polityki storage — brak tabeli storage.buckets na tym serwerze';
    RETURN;
  END IF;

  INSERT INTO storage.buckets (id, name, public)
  VALUES ('netpunkt', 'netpunkt', false)
  ON CONFLICT (id) DO UPDATE SET public = false;

  DROP POLICY IF EXISTS netpunkt_avatar_insert ON storage.objects;
  DROP POLICY IF EXISTS netpunkt_avatar_select_own ON storage.objects;
  DROP POLICY IF EXISTS netpunkt_avatar_update_own ON storage.objects;
  DROP POLICY IF EXISTS netpunkt_avatar_delete_own ON storage.objects;

  CREATE POLICY netpunkt_avatar_insert ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
      bucket_id = 'netpunkt'
      AND (storage.foldername(name))[1] = 'avatars'
      AND (storage.foldername(name))[2] = auth.uid()::text
    );

  CREATE POLICY netpunkt_avatar_select_own ON storage.objects
    FOR SELECT TO authenticated
    USING (
      bucket_id = 'netpunkt'
      AND (storage.foldername(name))[1] = 'avatars'
      AND (storage.foldername(name))[2] = auth.uid()::text
    );

  CREATE POLICY netpunkt_avatar_update_own ON storage.objects
    FOR UPDATE TO authenticated
    USING (
      bucket_id = 'netpunkt'
      AND (storage.foldername(name))[1] = 'avatars'
      AND (storage.foldername(name))[2] = auth.uid()::text
    )
    WITH CHECK (
      bucket_id = 'netpunkt'
      AND (storage.foldername(name))[1] = 'avatars'
      AND (storage.foldername(name))[2] = auth.uid()::text
    );

  CREATE POLICY netpunkt_avatar_delete_own ON storage.objects
    FOR DELETE TO authenticated
    USING (
      bucket_id = 'netpunkt'
      AND (storage.foldername(name))[1] = 'avatars'
      AND (storage.foldername(name))[2] = auth.uid()::text
    );
END;
$storage$;