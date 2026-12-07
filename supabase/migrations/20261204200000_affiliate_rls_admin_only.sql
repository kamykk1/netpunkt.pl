/*
  Utworzenie na bazach już zmigrowanych: RLS affiliate_orders / affiliate_offers
  tylko dla moderatorów (CRUD ofert, podgląd/edycja wszystkich zamówień).
*/

DROP POLICY IF EXISTS "anon_select_affiliate_offers" ON public.affiliate_offers;
CREATE POLICY "anon_select_affiliate_offers" ON public.affiliate_offers
  FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR lower(COALESCE(status, '')) IN ('active', 'approved')
  );

DROP POLICY IF EXISTS "auth_insert_affiliate_offers" ON public.affiliate_offers;
CREATE POLICY "auth_insert_affiliate_offers" ON public.affiliate_offers
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "auth_update_affiliate_offers" ON public.affiliate_offers;
CREATE POLICY "auth_update_affiliate_offers" ON public.affiliate_offers
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "auth_delete_affiliate_offers" ON public.affiliate_offers;
CREATE POLICY "auth_delete_affiliate_offers" ON public.affiliate_offers
  FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_select_all_affiliate_orders" ON public.affiliate_orders;
CREATE POLICY "admin_select_all_affiliate_orders" ON public.affiliate_orders
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_update_affiliate_orders" ON public.affiliate_orders;
CREATE POLICY "admin_update_affiliate_orders" ON public.affiliate_orders
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());