/*
  Publish security: partner_transactions tylko z backendu (postback / edge).
*/
DROP POLICY IF EXISTS "pt_insert" ON public.partner_transactions;
CREATE POLICY "pt_insert" ON public.partner_transactions
  FOR INSERT TO authenticated
  WITH CHECK (false);