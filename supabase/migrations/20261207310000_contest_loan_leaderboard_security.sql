/*
  Konkursy finansowe: ograniczenie RPC i widoku loan_leaderboard.
  - determine_highest_loan_winner: tylko administrator.
  - Ranking publiczny: anonimizacja innych użytkowników (bez e-maili).
  - Pełny ranking: osobna funkcja tylko dla admina.
*/

-- Bezpośredni SELECT na widoku — tylko backend (funkcje poniżej).
REVOKE ALL ON public.loan_leaderboard FROM PUBLIC;
REVOKE SELECT ON public.loan_leaderboard FROM anon, authenticated;
GRANT SELECT ON public.loan_leaderboard TO service_role;

CREATE OR REPLACE FUNCTION public.public_loan_leaderboard(p_limit int DEFAULT 10)
RETURNS TABLE (
  user_id uuid,
  display_name text,
  highest_loan numeric,
  loan_count bigint,
  total_loans numeric,
  latest_loan_date timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    ll.user_id,
    CASE
      WHEN auth.uid() IS NOT NULL AND ll.user_id = auth.uid() THEN COALESCE(NULLIF(trim(ll.display_name), ''), 'Ty')
      ELSE COALESCE(
        NULLIF(trim(left(COALESCE(NULLIF(trim(ll.display_name), ''), '?'), 1)), '') || '***',
        'Użytkownik'
      )
    END AS display_name,
    ll.highest_loan,
    ll.loan_count,
    ll.total_loans,
    ll.latest_loan_date
  FROM public.loan_leaderboard ll
  ORDER BY ll.highest_loan DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 10), 1), 50);
$$;

CREATE OR REPLACE FUNCTION public.admin_loan_leaderboard(p_limit int DEFAULT 50)
RETURNS TABLE (
  user_id uuid,
  display_name text,
  login text,
  highest_loan numeric,
  loan_count bigint,
  total_loans numeric,
  latest_loan_date timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;
  RETURN QUERY
    SELECT
      ll.user_id,
      ll.display_name,
      up.login,
      ll.highest_loan,
      ll.loan_count,
      ll.total_loans,
      ll.latest_loan_date
    FROM public.loan_leaderboard ll
    LEFT JOIN public.user_profiles up ON up.id = ll.user_id
    ORDER BY ll.highest_loan DESC NULLS LAST
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
END;
$$;

-- Zmiana kolumn OUT (email → login) wymaga DROP w PostgreSQL.
DROP FUNCTION IF EXISTS public.determine_highest_loan_winner(uuid);

CREATE OR REPLACE FUNCTION public.determine_highest_loan_winner(p_contest_id uuid)
RETURNS TABLE (
  user_id uuid,
  display_name text,
  login text,
  highest_loan numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_contest record;
  v_start_date timestamptz;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  SELECT * INTO v_contest FROM public.contests WHERE id = p_contest_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_start_date := v_contest.created_date;

  RETURN QUERY
    SELECT
      ll.user_id,
      ll.display_name,
      up.login,
      ll.highest_loan
    FROM public.loan_leaderboard ll
    LEFT JOIN public.user_profiles up ON up.id = ll.user_id
    WHERE ll.latest_loan_date >= v_start_date
      AND (v_contest.end_date IS NULL OR ll.latest_loan_date <= v_contest.end_date)
    ORDER BY ll.highest_loan DESC NULLS LAST
    LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.public_loan_leaderboard(int) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_loan_leaderboard(int) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.determine_highest_loan_winner(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.public_loan_leaderboard(int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_loan_leaderboard(int) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.determine_highest_loan_winner(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.determine_highest_loan_winner(uuid) TO service_role;