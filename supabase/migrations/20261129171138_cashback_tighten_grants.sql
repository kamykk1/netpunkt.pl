/*
# Cashback: zawężenie grantów do minimum

1. Problem
   Projekt bazy ma włączone domyślne uprawnienia dające anon/authenticated
   pełne CRUD na nowych tabelach mimo węższych polityk RLS. Granty nadcompensują
   polityki i zwiększają powierzchnię ataku (RLS nadal blokuje, ale regułą
   dobrej higieny jest grant = dokładnie ten zestaw akcji, na który pozwalają
   polityki).

2. Zmiany
   - REVOKE wszystkich uprawnień anon i authenticated na 5 tabelach cashback,
     potem GRANT dokładnie według polityk:
     - cashback_stores, cashback_coupons: SELECT dla authenticated.
     - cashback_clicks: SELECT, INSERT dla authenticated.
     - cashback_tx: SELECT dla authenticated.
     - cashback_payouts: SELECT, INSERT dla authenticated.
   - service_role: pełny dostęp (edge functions, postbacki).
3. Bez zmian
   - Polityki RLS i schemat — bez zmian.
*/

REVOKE ALL ON cashback_stores FROM anon, authenticated;
REVOKE ALL ON cashback_coupons FROM anon, authenticated;
REVOKE ALL ON cashback_clicks FROM anon, authenticated;
REVOKE ALL ON cashback_tx FROM anon, authenticated;
REVOKE ALL ON cashback_payouts FROM anon, authenticated;

GRANT SELECT ON cashback_stores TO authenticated;
GRANT SELECT ON cashback_coupons TO authenticated;
GRANT SELECT, INSERT ON cashback_clicks TO authenticated;
GRANT SELECT ON cashback_tx TO authenticated;
GRANT SELECT, INSERT ON cashback_payouts TO authenticated;
GRANT ALL ON cashback_stores, cashback_coupons, cashback_clicks, cashback_tx, cashback_payouts TO service_role;
