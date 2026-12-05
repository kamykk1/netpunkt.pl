/*
  Wnioski o wypłatę tylko przez process-withdrawal (service_role).
  Zalogowany użytkownik nie może wstawiać wierszy przez PostgREST.
*/

DROP POLICY IF EXISTS "payments_insert" ON public.payment_requests;

REVOKE INSERT ON TABLE public.payment_requests FROM authenticated, anon;
GRANT INSERT ON TABLE public.payment_requests TO service_role;