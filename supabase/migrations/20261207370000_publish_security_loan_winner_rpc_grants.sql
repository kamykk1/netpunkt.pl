/*
  Publish: determine_highest_loan_winner — nie wywoływalne z API użytkownika.
  Panel admina używa admin_determine_highest_loan_winner (is_admin + DEFINER).
*/

REVOKE EXECUTE ON FUNCTION public.determine_highest_loan_winner(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.determine_highest_loan_winner(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_determine_highest_loan_winner(p_contest_id uuid)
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
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;
  RETURN QUERY SELECT * FROM public.determine_highest_loan_winner(p_contest_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_determine_highest_loan_winner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_determine_highest_loan_winner(uuid) TO authenticated;