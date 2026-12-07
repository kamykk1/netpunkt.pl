/*
  Uzupełnienie po częściowej migracji 20261207310000 (błąd „cannot change return type”).
  Bezpieczne ponowienie: DROP + CREATE determine_highest_loan_winner.
*/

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

REVOKE ALL ON FUNCTION public.determine_highest_loan_winner(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.determine_highest_loan_winner(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.determine_highest_loan_winner(uuid) TO authenticated;