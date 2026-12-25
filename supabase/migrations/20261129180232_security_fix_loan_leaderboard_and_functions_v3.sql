/*
# Fix bezpieczeństwa: loan_leaderboard (recreate) + funkcje SECURITY DEFINER

1. Problem (audyt bezpieczeństwa bazy)
   a) Widok `loan_leaderboard` był SECURITY DEFINER i odczytywał `auth.users`
      (kolumna `email` varchar 255), a wykonywanie miało także `anon`. Skutek:
      każdy niezalogowany mógł przez API pobrać listę e-maili użytkowników.
   b) Funkcje SECURITY DEFINER przyznające punkty wykonywalne przez `anon`
      i/lub `authenticated` bez potrzeby (ryzyko samowego przyznawania punktów):
      `award_confirmed_transaction_points`, `award_offerwall_points`,
      `trigger_award_points_on_confirm` (triggerowa), `calculate_financial_points`,
      `determine_highest_loan_winner`, `abandon_game_room`.

2. Zmiany
   - Widok `loan_leaderboard`: DROP + CREATE z `security_invoker = true`
     (RLS działa naprawdę) i BEZ `auth.users` — zamiast e-maila zwraca
     publiczny login (`user_profiles.login`) pod starą nazwą kolumny `email`
     (varchar, przez jawne rzutowanie::varchar(255)), więc frontend działa bez zmian.
   - Funkcje: REVOKE/GRANT EXECUTE — czysto serwerowe tylko dla service_role;
     używane przez zalogowanych bez anon.
   - Grant SELECT na widok dla authenticated (panel admina i konkursy).

3. Bez zmian
   - Schemat tabel, polityki RLS, funkcje cashback — bez zmian.
*/

DROP VIEW IF EXISTS public.loan_leaderboard;

CREATE VIEW public.loan_leaderboard WITH (security_invoker = true) AS
SELECT
  pt.user_id,
  up.display_name,
  (up.login)::varchar(255) AS email,
  MAX(pt.amount_pln) AS highest_loan,
  SUM(pt.amount_pln) AS total_loans,
  COUNT(*) AS loan_count,
  MAX(pt.created_date) AS latest_loan_date
FROM partner_transactions pt
JOIN user_profiles up ON up.id = pt.user_id
WHERE pt.status IN ('confirmed', 'paid')
  AND pt.amount_pln IS NOT NULL AND pt.amount_pln > 0
  AND pt.product_type IN ('loan', 'mortgage')
GROUP BY pt.user_id, up.display_name, up.login;

GRANT SELECT ON public.loan_leaderboard TO authenticated;

REVOKE EXECUTE ON FUNCTION public.award_confirmed_transaction_points(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_confirmed_transaction_points(uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.award_offerwall_points(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_offerwall_points(uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.trigger_award_points_on_confirm() FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.calculate_financial_points(text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.calculate_financial_points(text, numeric) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.determine_highest_loan_winner(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.determine_highest_loan_winner(uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.abandon_game_room(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.abandon_game_room(uuid) TO authenticated;
